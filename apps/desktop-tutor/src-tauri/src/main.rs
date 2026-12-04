// Hide the console window on Windows release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ws_bridge;

fn main() {
    tauri::Builder::default()
        .setup(|_app| {
            tauri::async_runtime::spawn(async {
                if let Err(err) = ws_bridge::run(ws_bridge::DEFAULT_PORT).await {
                    eprintln!("[bridge] failed to start on port {}: {err}", ws_bridge::DEFAULT_PORT);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the AI Visual Coding Mentor");
}
