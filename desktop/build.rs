use std::{env, fmt::Write, fs, path::PathBuf, process::Command};

// Same version scheme as tools/version.mjs. A source archive without Git
// still builds offline, with the original "dev" label.
fn version() -> Option<String> {
    let git = |args: &[&str]| {
        let out = Command::new("git").args(args).output().ok()?;
        out.status
            .success()
            .then(|| String::from_utf8_lossy(&out.stdout).trim().to_owned())
    };
    let hash = git(&["rev-parse", "HEAD"])?;
    let short = hash.get(..7)?;
    if git(&["rev-parse", "--is-shallow-repository"])? == "true" {
        return Some(format!("dev · {short}"));
    }
    let number = git(&["rev-list", "--count", &hash])?;
    Some(format!("1.0.{number} · {short}"))
}

fn main() {
    println!("cargo:rerun-if-changed=../public");
    println!("cargo:rerun-if-changed=RaidPath.ico");
    for path in ["../.git/HEAD", "../.git/refs/heads", "../.git/packed-refs"] {
        if std::path::Path::new(path).exists() {
            println!("cargo:rerun-if-changed={path}");
        }
    }
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let html = fs::read_to_string("../public/index.html").unwrap();
    let build = version().unwrap_or_else(|| "dev".into());
    let html = html.replace(
        "name=\"raidpath-version\" content=\"dev\"",
        &format!("name=\"raidpath-version\" content=\"{build}\""),
    );
    fs::write(out.join("index.html"), html).unwrap();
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
            if matches!(
                path.file_name().unwrap().to_str(),
                Some("Labs.svg" | "Interchange.svg")
            ) {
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
                "webp"
                    if ["preview-", "quest-", "access-", "exit-", "item-"]
                        .iter()
                        .any(|prefix| {
                            path.file_name()
                                .unwrap()
                                .to_string_lossy()
                                .starts_with(prefix)
                        }) =>
                {
                    "image/webp"
                }
                "woff2" => "font/woff2",
                "txt" => "text/plain; charset=utf-8",
                _ => continue,
            };
            let name = format!("/{}{}", dir, path.file_name().unwrap().to_str().unwrap());
            if name == "/index.html" {
                writeln!(assets, "{name:?} => Some(({mime:?}, include_bytes!(concat!(env!(\"OUT_DIR\"), \"/index.html\")))),").unwrap();
                continue;
            }
            writeln!(assets, "{name:?} => Some(({mime:?}, include_bytes!(concat!(env!(\"CARGO_MANIFEST_DIR\"), \"/../public\", {name:?})))),").unwrap();
        }
    }
    fs::write(
        out.join("assets.rs"),
        format!("match path {{ {assets} _ => None }}"),
    )
    .unwrap();
}
