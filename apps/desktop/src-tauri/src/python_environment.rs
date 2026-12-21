//! Python virtual environments found in a project, and how terminals activate them.
//!
//! A terminal that starts in a folder with `.venv`, `venv` or `env` (or below one, up to the
//! workspace root) activates that environment. Shells that pude knows run the environment's own
//! activate script after the user's startup files, so the prompt shows the environment and its
//! executables stay first on `PATH` even when a login profile reorders it.

use std::env;
use std::ffi::OsString;
#[cfg(unix)]
use std::fs;
#[cfg(unix)]
use std::io;
use std::path::{Path, PathBuf};

const VIRTUAL_ENVIRONMENT_NAMES: [&str; 3] = [".venv", "venv", "env"];

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PythonEnvironment {
    pub root: PathBuf,
    pub scripts: PathBuf,
}

impl PythonEnvironment {
    pub fn name(&self) -> String {
        self.root
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned()
    }

    /// The activate script for a POSIX shell (`activate`), fish or csh, when it exists.
    #[cfg(unix)]
    pub fn activate_script(&self, shell: ShellKind) -> Option<PathBuf> {
        let name = match shell {
            ShellKind::Fish => "activate.fish",
            ShellKind::Csh => "activate.csh",
            ShellKind::PowerShell => "Activate.ps1",
            ShellKind::Zsh | ShellKind::Bash | ShellKind::Other => "activate",
        };
        Some(self.scripts.join(name)).filter(|script| script.is_file())
    }

    /// `VIRTUAL_ENV` and a `PATH` with the environment's executables first.
    pub fn variables(&self) -> Option<[(OsString, OsString); 2]> {
        let existing = env::var_os("PATH").unwrap_or_default();
        let path = env::join_paths(
            std::iter::once(self.scripts.clone()).chain(env::split_paths(&existing)),
        )
        .ok()?;
        Some([
            ("VIRTUAL_ENV".into(), self.root.clone().into_os_string()),
            ("PATH".into(), path),
        ])
    }
}

#[cfg(unix)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ShellKind {
    Zsh,
    Bash,
    Fish,
    Csh,
    PowerShell,
    Other,
}

#[cfg(unix)]
impl ShellKind {
    pub fn of(shell: &str) -> Self {
        let name = Path::new(shell)
            .file_stem()
            .unwrap_or_default()
            .to_string_lossy()
            .to_ascii_lowercase();
        match name.as_str() {
            "zsh" => Self::Zsh,
            "bash" => Self::Bash,
            "fish" => Self::Fish,
            "csh" | "tcsh" => Self::Csh,
            "pwsh" | "powershell" => Self::PowerShell,
            _ => Self::Other,
        }
    }
}

/// The nearest complete virtual environment in `directory` or one of its parents, never going
/// above `workspace`. Outside the workspace only `directory` itself is checked.
pub fn find_python_environment(directory: &Path, workspace: &Path) -> Option<PythonEnvironment> {
    let inside_workspace = !workspace.as_os_str().is_empty() && directory.starts_with(workspace);
    let mut current = Some(directory);
    while let Some(folder) = current {
        if let Some(environment) = environment_in(folder) {
            return Some(environment);
        }
        if !inside_workspace || folder == workspace {
            break;
        }
        current = folder.parent();
    }
    None
}

fn environment_in(folder: &Path) -> Option<PythonEnvironment> {
    VIRTUAL_ENVIRONMENT_NAMES.iter().find_map(|name| {
        let root = folder.join(name);
        if !root.join("pyvenv.cfg").is_file() {
            return None;
        }
        let scripts = root.join(if cfg!(windows) { "Scripts" } else { "bin" });
        let python = scripts.join(if cfg!(windows) {
            "python.exe"
        } else {
            "python"
        });
        python
            .is_file()
            .then_some(PythonEnvironment { root, scripts })
    })
}

/// How to start an interactive login shell so it ends with the environment activated.
#[cfg(unix)]
#[derive(Debug, Default, PartialEq, Eq)]
pub struct ShellLaunch {
    pub args: Vec<OsString>,
    pub env: Vec<(OsString, OsString)>,
}

#[cfg(unix)]
const ACTIVATE_VARIABLE: &str = "PUDE_PYTHON_ACTIVATE";

/// zsh reads its startup files from `$ZDOTDIR`. These stand-ins read the user's own files in
/// order and source the activate script last, after `.zlogin`.
#[cfg(unix)]
const ZSH_FILES: [(&str, &str); 4] = [
    (
        ".zshenv",
        r#"ZDOTDIR="${PUDE_USER_ZDOTDIR:-$HOME}"
[[ -f "$ZDOTDIR/.zshenv" ]] && builtin source "$ZDOTDIR/.zshenv"
PUDE_USER_ZDOTDIR="$ZDOTDIR"
ZDOTDIR="$PUDE_ZDOTDIR"
"#,
    ),
    (
        ".zprofile",
        r#"ZDOTDIR="$PUDE_USER_ZDOTDIR"
[[ -f "$ZDOTDIR/.zprofile" ]] && builtin source "$ZDOTDIR/.zprofile"
PUDE_USER_ZDOTDIR="$ZDOTDIR"
ZDOTDIR="$PUDE_ZDOTDIR"
"#,
    ),
    (
        ".zshrc",
        r#"ZDOTDIR="$PUDE_USER_ZDOTDIR"
[[ -f "$ZDOTDIR/.zshrc" ]] && builtin source "$ZDOTDIR/.zshrc"
PUDE_USER_ZDOTDIR="$ZDOTDIR"
ZDOTDIR="$PUDE_ZDOTDIR"
"#,
    ),
    (
        ".zlogin",
        r#"ZDOTDIR="$PUDE_USER_ZDOTDIR"
[[ -f "$ZDOTDIR/.zlogin" ]] && builtin source "$ZDOTDIR/.zlogin"
[[ -z "$PUDE_ZDOTDIR_WAS_SET" && "$ZDOTDIR" == "$HOME" ]] && unset ZDOTDIR
[[ -n "$PUDE_PYTHON_ACTIVATE" && -f "$PUDE_PYTHON_ACTIVATE" ]] && builtin source "$PUDE_PYTHON_ACTIVATE"
unset PUDE_ZDOTDIR PUDE_USER_ZDOTDIR PUDE_ZDOTDIR_WAS_SET PUDE_PYTHON_ACTIVATE
"#,
    ),
];

/// bash runs this instead of `~/.bashrc`; it reads the login files a login shell would.
#[cfg(unix)]
const BASH_RC: &str = r#"[ -f /etc/profile ] && . /etc/profile
if [ -f "$HOME/.bash_profile" ]; then . "$HOME/.bash_profile"
elif [ -f "$HOME/.bash_login" ]; then . "$HOME/.bash_login"
elif [ -f "$HOME/.profile" ]; then . "$HOME/.profile"
fi
[ -n "$PUDE_PYTHON_ACTIVATE" ] && [ -f "$PUDE_PYTHON_ACTIVATE" ] && . "$PUDE_PYTHON_ACTIVATE"
unset PUDE_PYTHON_ACTIVATE
"#;

/// Arguments and variables for the integrated terminal's login shell. `integration_directory`
/// holds the zsh and bash startup stand-ins.
#[cfg(unix)]
pub fn login_shell_launch(
    shell: &str,
    environment: Option<&PythonEnvironment>,
    integration_directory: &Path,
) -> ShellLaunch {
    let login = || vec![OsString::from("-l")];
    let Some(environment) = environment else {
        return ShellLaunch {
            args: login(),
            env: Vec::new(),
        };
    };
    let kind = ShellKind::of(shell);
    let script = environment.activate_script(kind);
    let launch = script.and_then(|script| {
        let activate = (OsString::from(ACTIVATE_VARIABLE), script.into_os_string());
        match kind {
            ShellKind::Zsh => {
                let directory = integration_directory.join("zsh");
                for (name, content) in ZSH_FILES {
                    write_if_changed(&directory.join(name), content).ok()?;
                }
                let mut variables = vec![
                    activate,
                    ("PUDE_ZDOTDIR".into(), directory.clone().into_os_string()),
                    ("ZDOTDIR".into(), directory.into_os_string()),
                ];
                if let Some(user) = env::var_os("ZDOTDIR") {
                    variables.push(("PUDE_USER_ZDOTDIR".into(), user));
                    variables.push(("PUDE_ZDOTDIR_WAS_SET".into(), "1".into()));
                }
                Some(ShellLaunch {
                    args: login(),
                    env: variables,
                })
            }
            ShellKind::Bash => {
                let rc = integration_directory.join("bash").join("bashrc");
                write_if_changed(&rc, BASH_RC).ok()?;
                Some(ShellLaunch {
                    args: vec!["--rcfile".into(), rc.into_os_string(), "-i".into()],
                    env: vec![activate],
                })
            }
            ShellKind::Fish => Some(ShellLaunch {
                args: vec![
                    "-l".into(),
                    "-C".into(),
                    "source \"$PUDE_PYTHON_ACTIVATE\"; set -e PUDE_PYTHON_ACTIVATE".into(),
                ],
                env: vec![activate],
            }),
            _ => None,
        }
    });
    launch.unwrap_or_else(|| ShellLaunch {
        args: login(),
        env: environment.variables().map(Vec::from).unwrap_or_default(),
    })
}

#[cfg(unix)]
fn write_if_changed(path: &Path, content: &str) -> io::Result<()> {
    if fs::read_to_string(path).is_ok_and(|existing| existing == content) {
        return Ok(());
    }
    let directory = path.parent().unwrap_or(Path::new("."));
    fs::create_dir_all(directory)?;
    // Terminals can start together; a rename never leaves a half-written file behind.
    let temporary = directory.join(format!(".{}.tmp", uuid::Uuid::new_v4()));
    fs::write(&temporary, content)?;
    fs::rename(&temporary, path).inspect_err(|_| {
        let _ = fs::remove_file(&temporary);
    })
}

pub fn active_notice(environment: &PythonEnvironment) -> String {
    format!("Python environment active: {}\r\n", environment.name())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn temporary_workspace() -> PathBuf {
        env::temp_dir().join(format!("pude-python-env-{}", uuid::Uuid::new_v4()))
    }

    fn create_environment(folder: &Path, name: &str) -> PythonEnvironment {
        let root = folder.join(name);
        let scripts = root.join(if cfg!(windows) { "Scripts" } else { "bin" });
        fs::create_dir_all(&scripts).unwrap();
        fs::write(root.join("pyvenv.cfg"), b"home = python").unwrap();
        fs::write(
            scripts.join(if cfg!(windows) {
                "python.exe"
            } else {
                "python"
            }),
            b"",
        )
        .unwrap();
        for script in ["activate", "activate.fish", "Activate.ps1"] {
            fs::write(scripts.join(script), b"").unwrap();
        }
        PythonEnvironment { root, scripts }
    }

    #[test]
    fn detects_only_complete_virtual_environments() {
        let workspace = temporary_workspace();
        let scripts = workspace
            .join(".venv")
            .join(if cfg!(windows) { "Scripts" } else { "bin" });
        fs::create_dir_all(&scripts).unwrap();
        assert!(find_python_environment(&workspace, &workspace).is_none());
        fs::write(workspace.join(".venv/pyvenv.cfg"), b"home = python").unwrap();
        assert!(find_python_environment(&workspace, &workspace).is_none());
        let environment = create_environment(&workspace, ".venv");
        assert_eq!(
            find_python_environment(&workspace, &workspace),
            Some(environment)
        );
        fs::remove_dir_all(workspace).unwrap();
    }

    #[test]
    fn searches_parents_up_to_the_workspace_root_only() {
        let outer = temporary_workspace();
        create_environment(&outer, "venv");
        let workspace = outer.join("project");
        let nested = workspace.join("src").join("pkg");
        fs::create_dir_all(&nested).unwrap();
        assert_eq!(find_python_environment(&nested, &workspace), None);
        let environment = create_environment(&workspace, ".venv");
        assert_eq!(
            find_python_environment(&nested, &workspace),
            Some(environment)
        );
        let closer = create_environment(&workspace.join("src"), "env");
        assert_eq!(find_python_environment(&nested, &workspace), Some(closer));
        fs::remove_dir_all(outer).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn shells_without_an_environment_start_as_login_shells() {
        let launch = login_shell_launch("/bin/zsh", None, Path::new("/unused"));
        assert_eq!(launch.args, vec![OsString::from("-l")]);
        assert!(launch.env.is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn zsh_sources_the_activate_script_after_the_user_files() {
        let workspace = temporary_workspace();
        let environment = create_environment(&workspace, ".venv");
        let integration = workspace.join("integration");
        let launch = login_shell_launch("/bin/zsh", Some(&environment), &integration);
        assert_eq!(launch.args, vec![OsString::from("-l")]);
        let value = |name: &str| {
            launch
                .env
                .iter()
                .find(|(key, _)| key == name)
                .map(|(_, value)| PathBuf::from(value))
        };
        assert_eq!(value("ZDOTDIR"), Some(integration.join("zsh")));
        assert_eq!(
            value(ACTIVATE_VARIABLE),
            Some(environment.scripts.join("activate"))
        );
        let zlogin = fs::read_to_string(integration.join("zsh/.zlogin")).unwrap();
        assert!(zlogin.contains("source \"$PUDE_PYTHON_ACTIVATE\""));
        fs::remove_dir_all(workspace).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn bash_and_fish_run_the_matching_activate_script() {
        let workspace = temporary_workspace();
        let environment = create_environment(&workspace, ".venv");
        let integration = workspace.join("integration");
        let bash = login_shell_launch("/bin/bash", Some(&environment), &integration);
        assert_eq!(bash.args[0], OsString::from("--rcfile"));
        assert!(integration.join("bash/bashrc").is_file());
        let fish = login_shell_launch("/opt/homebrew/bin/fish", Some(&environment), &integration);
        assert_eq!(
            fish.env,
            vec![(
                OsString::from(ACTIVATE_VARIABLE),
                environment.scripts.join("activate.fish").into_os_string()
            )]
        );
        fs::remove_dir_all(workspace).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn other_shells_get_the_environment_variables() {
        let workspace = temporary_workspace();
        let environment = create_environment(&workspace, ".venv");
        let launch = login_shell_launch("/bin/sh", Some(&environment), &workspace);
        assert_eq!(
            launch.env[0],
            (
                OsString::from("VIRTUAL_ENV"),
                environment.root.clone().into_os_string()
            )
        );
        assert_eq!(
            env::split_paths(&launch.env[1].1).next(),
            Some(environment.scripts.clone())
        );
        fs::remove_dir_all(workspace).unwrap();
    }
}
