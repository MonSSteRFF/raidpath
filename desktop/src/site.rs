use webview2_com::{
    Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL, COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL,
        ICoreWebView2_22,
    },
    WebResourceRequestedEventHandler, take_pwstr,
};
use windows::{
    Win32::UI::Shell::SHCreateMemStream,
    core::{HSTRING, Interface, PWSTR},
};
use wry::{WebView, WebViewExtWindows};

// Keep the origin used by previous releases so WebView2 reuses the same
// localStorage. Only this WebView sees these responses. No socket is created.
pub const ORIGIN: &str = "http://127.0.0.1:4173";

fn asset(path: &str) -> Option<(&'static str, &'static [u8])> {
    let path = path.split(['?', '#']).next().unwrap_or("/");
    let path = if path == "/" { "/index.html" } else { path };
    include!(concat!(env!("OUT_DIR"), "/assets.rs"))
}

struct Resource {
    status: i32,
    reason: &'static str,
    mime: &'static str,
    bytes: &'static [u8],
}

fn resource(uri: &str, method: &str) -> Resource {
    let error = |status, reason: &'static str| Resource {
        status,
        reason,
        mime: "text/plain",
        bytes: reason.as_bytes(),
    };
    let Some(path) = uri.strip_prefix(ORIGIN).filter(|p| p.starts_with('/')) else {
        return error(403, "Forbidden");
    };
    if !matches!(method, "GET" | "HEAD") {
        return error(405, "Method Not Allowed");
    }
    let Some((mime, bytes)) = asset(path) else {
        return error(404, "Not Found");
    };
    Resource {
        status: 200,
        reason: "OK",
        mime,
        bytes: if method == "HEAD" { &[] } else { bytes },
    }
}

// Install before navigating, including for the initial HTML. Complete unknown
// requests locally as well, even when another service happens to use 4173.
pub fn install(view: &WebView) -> windows::core::Result<()> {
    let webview = view.webview();
    let env = view.environment();
    let filter = HSTRING::from(format!("{ORIGIN}/*"));
    let mut token = 0;
    // The WebView and its callbacks run on the window's COM thread. WebView2
    // retains the handler. Each allocated request string goes to take_pwstr once.
    unsafe {
        if let Ok(v22) = webview.cast::<ICoreWebView2_22>() {
            v22.AddWebResourceRequestedFilterWithRequestSourceKinds(
                &filter,
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
                COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL,
            )?;
        } else {
            webview
                .AddWebResourceRequestedFilter(&filter, COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
        }
        webview.add_WebResourceRequested(
            &WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let request = args.Request()?;
                let mut uri = PWSTR::null();
                request.Uri(&mut uri)?;
                let uri = take_pwstr(uri);
                let mut method = PWSTR::null();
                request.Method(&mut method)?;
                let file = resource(&uri, &take_pwstr(method));
                let headers = HSTRING::from(format!(
                    "Content-Type: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-RaidPath-Source: embedded",
                    file.mime
                ));
                let stream = SHCreateMemStream(Some(file.bytes));
                let response = env.CreateWebResourceResponse(
                    stream.as_ref(), file.status, &HSTRING::from(file.reason), &headers,
                )?;
                args.SetResponse(&response)
            })),
            &mut token,
        )?;
    }
    Ok(())
}

pub fn launch_url(input: Option<&str>) -> Result<String, &'static str> {
    let Some(input) = input else {
        return Ok(format!("{ORIGIN}/"));
    };
    let Some((origin, query)) = input.trim().split_once("/?") else {
        return Err("Ожидается ссылка на карту RaidPath.");
    };
    if !matches!(origin, ORIGIN | "http://localhost:4173" | "https://monssterff.github.io/raidpath")
        || !query.split('&').any(|p| {
            p.strip_prefix("map=").is_some_and(|s| {
                !s.is_empty()
                    && s.bytes()
                        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
            })
        })
        || query.chars().any(char::is_control)
    {
        return Err("Ожидается локальная ссылка или ссылка на карту RaidPath с GitHub Pages.");
    }
    Ok(format!("{ORIGIN}/?{query}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn embedded_site() {
        for path in [
            "/",
            "/app.js",
            "/ui.js",
            "/ui.css",
            "/layout.css",
            "/wiki.js",
            "/map.js",
            "/projection.js",
            "/progress.js",
            "/assets/quest-book1.webp",
            "/assets/exit-802adb4eab478b.webp",
            "/assets/item-5448ba0b4bdc2d02308b456c.webp",
            "/profiles.js",
            "/campaign.js",
            "/taskData.js",
            "/taskModel.js",
            "/itemData.js",
            "/itemModel.js",
            "/raid.js",
            "/raid.css",
            "/corrections.js",
            "/correction-data.js",
            "/corrections.css",
            "/extraction.js",
            "/pace.js",
            "/sheets.js",
            "/waypoints.js",
            "/catalog.js",
            "/poi.js",
            "/atlas.js",
            "/surveys.js",
            "/passages.js",
            "/threats.js",
            "/pve.js",
            "/survey-portals.js",
            "/layers.js",
            "/ticket.js",
            "/boreas.js",
            "/season.js",
            "/assets/preview-icebreaker.webp",
            "/resize.js",
            "/assets/plan-end-of-the-line-5.svg",
            "/assets/plan-lab-1.svg",
            "/assets/plan-interchange-0.svg",
            "/assets/plan-factory-1.svg",
            "/assets/plan-customs-2.svg",
            "/assets/plan-reserve-0.svg",
            "/assets/lab.graph.json",
            "/assets/interchange.graph.json",
            "/assets/icons.svg",
            "/assets/lab.png",
            "/assets/interchange.png",
            "/assets/golos-text-cyrillic.woff2",
        ] {
            assert!(
                asset(path).is_some_and(|(_, data)| !data.is_empty()),
                "{path}"
            );
        }
        assert_eq!(launch_url(None).unwrap(), format!("{ORIGIN}/"));
        assert!(launch_url(Some("http://127.0.0.1:4173/?map=ground-zero-21")).is_ok());
        assert_eq!(asset("/?map=lab&q=quality"), asset("/"));
    }
    #[test]
    fn resources_are_local_and_scoped() {
        let get = |url| resource(url, "GET");
        assert_eq!(
            get("http://127.0.0.1:4173/?map=lab").bytes,
            asset("/").unwrap().1
        );
        assert_eq!(
            get("http://127.0.0.1:4173/assets/plan-end-of-the-line-0.svg").mime,
            "image/svg+xml"
        );
        assert_eq!(get("http://127.0.0.1:4173/health").status, 404);
        assert_eq!(get("http://127.0.0.1:4173/unknown").status, 404);
        assert_eq!(get("http://127.0.0.1:41730/").status, 403);
        assert!(resource("http://127.0.0.1:4173/", "HEAD").bytes.is_empty());
        assert_eq!(resource("http://127.0.0.1:4173/", "POST").status, 405);
    }
    #[test]
    fn map_links() {
        let url = "http://127.0.0.1:4173/?map=interchange&q=files&done=idea&route=1";
        assert_eq!(launch_url(Some(url)).unwrap(), url);
        assert_eq!(
            launch_url(Some("https://monssterff.github.io/raidpath/?map=lab&q=crumbs")).unwrap(),
            format!("{ORIGIN}/?map=lab&q=crumbs")
        );
        assert!(launch_url(Some("http://example.org/?map=lab")).is_err());
        assert!(launch_url(Some("http://localhost:4173/?map=lab")).is_ok());
    }
}
