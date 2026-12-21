//! Opens a folder in the operating system's own terminal, with the project's Python
//! environment activated when the folder or one of its parents in the workspace has one.

use std::path::Path;
#[cfg(not(target_os = "macos"))]
use std::process::Command;

use crate::blocking::BlockingClass;
use crate::python_environment::{find_python_environment, PythonEnvironment};
use crate::{decode_wire_path, run_blocking};

#[tauri::command(async)]
pub(crate) async fn open_in_system_terminal(
    path: String,
    workspace: String,
    activate_python_environment: bool,
) -> Result<(), String> {
    run_blocking(
        "Unable to open the terminal",
        BlockingClass::File,
        move || {
            let path = decode_wire_path(&path);
            let directory = if path.is_dir() {
                path
            } else {
                path.parent()
                    .map(Path::to_path_buf)
                    .filter(|parent| parent.is_dir())
                    .ok_or("The folder is no longer available.")?
            };
            let environment = activate_python_environment
                .then(|| find_python_environment(&directory, &decode_wire_path(&workspace)))
                .flatten();
            open(&directory, environment.as_ref())
        },
    )
    .await
}

#[cfg(target_os = "macos")]
fn open(directory: &Path, environment: Option<&PythonEnvironment>) -> Result<(), String> {
    use crate::python_environment::ShellKind;
    use std::process::Command;

    let shell = std::env::var("SHELL").unwrap_or_default();
    let Some(script) =
        environment.and_then(|environment| environment.activate_script(ShellKind::of(&shell)))
    else {
        let status = Command::new("open")
            .args(["-a", "Terminal"])
            .arg(directory)
            .status()
            .map_err(|error| error.to_string())?;
        return status
            .success()
            .then_some(())
            .ok_or_else(|| "Terminal could not open the folder.".to_string());
    };
    // Terminal runs the command in the new window's shell after its startup files, as if typed.
    let command = format!(
        "cd {} && source {}",
        posix_quote(&directory.to_string_lossy()),
        posix_quote(&script.to_string_lossy())
    );
    let output = Command::new("osascript")
        .args([
            "-e",
            "on run argv",
            "-e",
            "tell application \"Terminal\"",
            "-e",
            "if it is running then",
            "-e",
            "do script (item 1 of argv)",
            "-e",
            "else",
            "-e",
            "activate",
            "-e",
            "do script (item 1 of argv) in window 1",
            "-e",
            "end if",
            "-e",
            "activate",
            "-e",
            "end tell",
            "-e",
            "end run",
        ])
        .arg(command)
        .output()
        .map_err(|error| error.to_string())?;
    if output.status.success() {
        return Ok(());
    }
    let error = String::from_utf8_lossy(&output.stderr);
    // -1743: the user has not allowed pude to control Terminal.
    if error.contains("-1743") {
        return Err("Allow pude to control Terminal in System Settings > Privacy & Security > Automation, then try again.".to_string());
    }
    Err(format!(
        "Terminal could not open the folder. {}",
        error.trim()
    ))
}

#[cfg(windows)]
fn open(directory: &Path, environment: Option<&PythonEnvironment>) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;

    // A new console opens in the default terminal app: Windows Terminal on Windows 11.
    let mut command = Command::new(crate::terminal::windows_shell());
    command
        .current_dir(directory)
        .creation_flags(CREATE_NEW_CONSOLE);
    add_environment(&mut command, environment);
    spawn_detached(command)
}

#[cfg(all(unix, not(target_os = "macos")))]
fn open(directory: &Path, environment: Option<&PythonEnvironment>) -> Result<(), String> {
    for terminal in ["x-terminal-emulator", "gnome-terminal", "konsole", "xterm"] {
        let mut command = Command::new(terminal);
        command.current_dir(directory);
        add_environment(&mut command, environment);
        if spawn_detached(command).is_ok() {
            return Ok(());
        }
    }
    Err("No terminal app was found.".to_string())
}

#[cfg(not(target_os = "macos"))]
fn add_environment(command: &mut Command, environment: Option<&PythonEnvironment>) {
    if let Some(variables) = environment.and_then(PythonEnvironment::variables) {
        command.envs(variables).env_remove("PYTHONHOME");
    }
}

#[cfg(not(target_os = "macos"))]
fn spawn_detached(mut command: Command) -> Result<(), String> {
    let mut child = command.spawn().map_err(|error| error.to_string())?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn posix_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', r"'\''"))
}

#[cfg(test)]
mod tests {
    use super::posix_quote;

    #[test]
    fn quotes_paths_for_the_shell() {
        assert_eq!(
            posix_quote("/Users/me/my project"),
            "'/Users/me/my project'"
        );
        assert_eq!(posix_quote("/tmp/it's"), r"'/tmp/it'\''s'");
    }
}
