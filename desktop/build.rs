use std::{env, fmt::Write, fs, path::PathBuf};

fn main() {
    println!("cargo:rerun-if-changed=../public");
    println!("cargo:rerun-if-changed=RaidPath.ico");
    winresource::WindowsResource::new()
        .set_icon("RaidPath.ico")
        .set("ProductName", "RaidPath")
        .set("FileDescription", "RaidPath — планировщик рейда")
        .set("OriginalFilename", "RaidPath.exe")
        .set("InternalName", "RaidPath")
        .compile()
        .expect("Windows resource compilation failed");

    // Include only the static website, never project files.
    let mut assets = String::new();
    for dir in ["", "assets/"] {
        let path = PathBuf::from("../public").join(dir);
        let mut files = fs::read_dir(path)
            .unwrap()
            .map(|p| p.unwrap().path())
            .collect::<Vec<_>>();
        files.sort();
        for path in files.into_iter().filter(|p| p.is_file()) {
            // The old raster survey and source SVGs are only build inputs.
            if matches!(path.file_name().unwrap().to_str(), Some("Labs.svg" | "Interchange.svg")) {
                continue;
            }
            let mime = match path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or_default()
            {
                "html" => "text/html; charset=utf-8",
                "css" => "text/css; charset=utf-8",
                "js" => "text/javascript; charset=utf-8",
                "json" => "application/json",
                "svg" => "image/svg+xml",
                "png" => "image/png",
                "webp" if ["preview-", "quest-", "access-", "exit-", "item-"].iter().any(|prefix|
                    path.file_name().unwrap().to_string_lossy().starts_with(prefix)
                ) => "image/webp",
                "woff2" => "font/woff2",
                "txt" => "text/plain; charset=utf-8",
                _ => continue,
            };
            let name = format!("/{}{}", dir, path.file_name().unwrap().to_str().unwrap());
            writeln!(assets, "{name:?} => Some(({mime:?}, include_bytes!(concat!(env!(\"CARGO_MANIFEST_DIR\"), \"/../public\", {name:?})))),").unwrap();
        }
    }
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    fs::write(
        out.join("assets.rs"),
        format!("match path {{ {assets} _ => None }}"),
    )
    .unwrap();
}
