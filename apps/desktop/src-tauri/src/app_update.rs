use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
enum UpdateStage {
    #[default]
    Idle,
    Available(Update),
    Downloaded(Update, Vec<u8>),
}

#[derive(Default)]
pub struct UpdateState {
    stage: Mutex<UpdateStage>,
    install_on_exit: AtomicBool,
}

impl UpdateState {
    fn stage(&self) -> Result<MutexGuard<'_, UpdateStage>, String> {
        self.stage
            .lock()
            .map_err(|_| "Update state is unavailable.".to_string())
    }

    /// Called when a quit request is aborted, so a later normal quit does not install the update.
    pub fn cancel_install_on_exit(&self) {
        self.install_on_exit.store(false, Ordering::SeqCst);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    version: String,
    notes: Option<String>,
    /// The portable build cannot install updates; it opens the release page instead.
    manual: bool,
}

impl UpdateInfo {
    fn of(update: &Update) -> Self {
        Self {
            version: update.version.clone(),
            notes: update.body.clone(),
            manual: is_portable(),
        }
    }
}

/// The Windows installer puts `uninstall.exe` next to pude.exe; the portable zip has none.
fn is_portable() -> bool {
    cfg!(windows)
        && std::env::current_exe()
            .ok()
            .and_then(|executable| {
                executable
                    .parent()
                    .map(|folder| folder.join("uninstall.exe"))
            })
            .is_some_and(|uninstaller| !uninstaller.exists())
}

const RELEASES_URL: &str = "https://github.com/MajajaX/pude/releases";

/// Opens the GitHub release of `version` in the default browser.
#[tauri::command(async)]
pub fn open_release_page(version: String) -> Result<(), String> {
    if version.is_empty()
        || !version.chars().all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '+')
        })
    {
        return Err("The release version is not valid.".to_string());
    }
    let url = format!("{RELEASES_URL}/tag/v{version}");
    let program = if cfg!(windows) {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    let mut child = std::process::Command::new(program)
        .arg(url)
        .spawn()
        .map_err(|_| "Unable to open the release page.".to_string())?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[tauri::command]
pub async fn check_for_update(
    app: AppHandle,
    state: State<'_, UpdateState>,
) -> Result<Option<UpdateInfo>, String> {
    // Another window may already have downloaded the update; keep it.
    if let UpdateStage::Downloaded(update, _) = &*state.stage()? {
        return Ok(Some(UpdateInfo::of(update)));
    }
    super::plugin_security::ensure_tls_provider_installed();
    let update = app
        .updater()
        .map_err(|_| "Unable to prepare the update check.".to_string())?
        .check()
        .await
        .map_err(|_| {
            "Unable to check for updates. Check your connection and try again.".to_string()
        })?;
    let info = update.as_ref().map(UpdateInfo::of);
    *state.stage()? = match update {
        Some(update) => UpdateStage::Available(update),
        None => UpdateStage::Idle,
    };
    Ok(info)
}

#[tauri::command]
pub async fn download_update(state: State<'_, UpdateState>) -> Result<(), String> {
    if is_portable() {
        return Err(
            "The portable version cannot install updates. Download the new version instead."
                .to_string(),
        );
    }
    let update = match &*state.stage()? {
        UpdateStage::Available(update) => update.clone(),
        UpdateStage::Downloaded(..) => return Ok(()),
        UpdateStage::Idle => return Err("No update is available to download.".to_string()),
    };
    let bytes = update.download(|_, _| {}, || {}).await.map_err(|_| {
        "Unable to download the update. Check your connection and try again.".to_string()
    })?;
    *state.stage()? = UpdateStage::Downloaded(update, bytes);
    Ok(())
}

/// Quits through the normal two-phase quit gate; the update is installed once the app has exited.
#[tauri::command]
pub fn restart_to_update(app: AppHandle, state: State<'_, UpdateState>) -> Result<(), String> {
    if !matches!(&*state.stage()?, UpdateStage::Downloaded(..)) {
        return Err("The update has not been downloaded yet.".to_string());
    }
    state.install_on_exit.store(true, Ordering::SeqCst);
    app.exit(0);
    Ok(())
}

pub fn install_on_exit(app: &AppHandle) {
    let state = app.state::<UpdateState>();
    if !state.install_on_exit.swap(false, Ordering::SeqCst) {
        return;
    }
    let Ok(mut stage) = state.stage() else {
        return;
    };
    let UpdateStage::Downloaded(update, bytes) = std::mem::take(&mut *stage) else {
        return;
    };
    match update.install(bytes) {
        Ok(()) => tauri::process::restart(&app.env()),
        Err(error) => {
            super::app_log::log_error(&format!("Unable to install the update. {error}"));
            rfd::MessageDialog::new()
                .set_title("pude — update error")
                .set_description("pude could not install the update. Download the latest installer from pude.dev instead.")
                .show();
        }
    }
}
