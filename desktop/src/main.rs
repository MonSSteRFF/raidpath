#![windows_subsystem = "windows"]

mod site;

use std::{env, fs, path::PathBuf, rc::Rc};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    platform::windows::{IconExtWindows, WindowBuilderExtWindows},
    window::{Fullscreen, Icon, Theme, WindowBuilder},
};
use windows_sys::Win32::UI::{
    Shell::ShellExecuteW,
    WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW, SW_SHOWNORMAL},
};
use wry::{NewWindowResponse, WebContext, WebViewBuilder};

fn main() {
    if let Err(error) = run() {
        if env::args().nth(1).as_deref() == Some("--test-embedded") {
            std::process::exit(2);
        }
        let message: Vec<u16> = error.encode_utf16().chain([0]).collect();
        let title: Vec<u16> = "RaidPath".encode_utf16().chain([0]).collect();
        // Both UTF-16 buffers are null-terminated and live until the dialog closes.
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                message.as_ptr(),
                title.as_ptr(),
                MB_OK | MB_ICONERROR,
            );
        }
        std::process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let test = env::args().nth(1).as_deref() == Some("--test-embedded");
    let (url, profile) = if test {
        std::thread::spawn(|| {
            std::thread::sleep(std::time::Duration::from_secs(30));
            std::process::exit(3)
        });
        (
            site::launch_url(None)?,
            env::temp_dir().join(format!("RaidPath-check-{}", std::process::id())),
        )
    } else {
        let url = site::launch_url(env::args().nth(1).as_deref())?;
        (
            url,
            PathBuf::from(env::var_os("LOCALAPPDATA").ok_or("Недоступен каталог LocalAppData.")?)
                .join("RaidPath")
                .join("WebView2"),
        )
    };
    fs::create_dir_all(&profile)
        .map_err(|e| format!("Не удалось создать профиль RaidPath.\n{e}"))?;
    let allowed_origin = format!("{}/", site::ORIGIN);

    let event_loop = EventLoop::new();
    let icon = Icon::from_resource(1, None).ok();
    let window = Rc::new(
        WindowBuilder::new()
            .with_title("RaidPath")
            .with_window_icon(icon.clone())
            .with_taskbar_icon(icon)
            .with_theme(Some(Theme::Dark))
            .with_inner_size(LogicalSize::new(1360., 890.))
            .with_min_inner_size(LogicalSize::new(400., 480.))
            .with_maximized(true)
            .with_visible(false)
            .build(&event_loop)
            .map_err(|e| format!("Не удалось создать окно.\n{e}"))?,
    );

    let download_check = profile.join("corrections-check.json");
    let mut context = WebContext::new(Some(profile));
    let title_window = Rc::clone(&window);
    let full_window = Rc::clone(&window);
    let builder=WebViewBuilder::new_with_web_context(&mut context);
    // Test export in the isolated WebView profile, never in the player's Downloads.
    let builder=if test {
        let destination=download_check.clone();
        builder.with_download_started_handler(move |_, path|{
            *path=destination.clone();
            true
        }).with_download_completed_handler(move |_, _, ok|{
            let data=fs::read_to_string(&download_check).unwrap_or_default();
            let valid=ok && data.contains("raidpath-corrections") && data.contains("oneway") && data.contains("customs");
            std::process::exit(if valid {0} else {5});
        })
    }else{builder};
    let webview=builder
        .with_background_color((14,16,18,255))
        .with_devtools(false)
        .with_initialization_script(include_str!("desktop.js"))
        .with_initialization_script(if test {include_str!("check.js")} else {""})
        .with_navigation_handler(move |url|url.starts_with(&allowed_origin))
        .with_new_window_req_handler(|url,_| {
            if url.starts_with("https://escapefromtarkov.fandom.com/wiki/")
                || url == "https://github.com/MonSSteRFF/raidpath/issues/new?template=bug_report.yml" {
                let target: Vec<u16> = url.encode_utf16().chain([0]).collect();
                // Open documentation and the issue form in the user's browser.
                let result = unsafe {
                    ShellExecuteW(
                        std::ptr::null_mut(),
                        windows_sys::w!("open"),
                        target.as_ptr(),
                        std::ptr::null(),
                        std::ptr::null(),
                        SW_SHOWNORMAL,
                    )
                };
                if result as isize > 32 {return NewWindowResponse::Deny}
            }
            if url.starts_with("https://"){NewWindowResponse::Allow}else{NewWindowResponse::Deny}
        })
        .with_document_title_changed_handler(move |title|{
            if title.starts_with("RaidPath"){title_window.set_title(&title)}
        })
        .with_ipc_handler(move|req|match req.body().as_str(){
            "check-failed" if test=>std::process::exit(4),
            "fullscreen" if full_window.fullscreen().is_none()=>full_window.set_fullscreen(Some(Fullscreen::Borderless(None))),
            "fullscreen"|"windowed" if full_window.fullscreen().is_some()=>full_window.set_fullscreen(None),
            _=>{}
        })
        .build(window.as_ref()).map_err(|e|format!("Не удалось открыть WebView2. Проверь установку Microsoft Edge WebView2 Runtime.\n{e}"))?;
    site::install(&webview)
        .map_err(|e| format!("Не удалось подключить встроенные ресурсы.\n{e}"))?;
    webview
        .load_url(&url)
        .map_err(|e| format!("Не удалось открыть планировщик.\n{e}"))?;
    if !test {
        window.set_visible(true);
        let _ = webview.focus();
    }
    event_loop.run(move |event, _, control_flow| {
        let _keep_alive = (&window, &webview, &context);
        *control_flow = ControlFlow::Wait;
        if let Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } = event
        {
            *control_flow = ControlFlow::Exit;
        }
    })
}
