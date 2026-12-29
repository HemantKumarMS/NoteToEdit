import { app, BrowserWindow, dialog, session } from "electron";
import { serve } from "./app.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const sample = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "examples",
  "Welcome.md",
);
app.setName("NoteToEdit");
app
  .whenReady()
  .then(async () => {
    const exampleDir = path.join(app.getPath("userData"), "Examples");
    fs.mkdirSync(exampleDir, { recursive: true });
    const target = path.join(exampleDir, "Welcome.md");
    if (!fs.existsSync(target)) fs.copyFileSync(sample, target);
    let win = new BrowserWindow({
      width: 1380,
      height: 900,
      minWidth: 600,
      minHeight: 480,
      show: false,
      title: "NoteToEdit",
      autoHideMenuBar: true,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false,
      },
    });
    session.defaultSession.setPermissionRequestHandler((_w, _p, cb) =>
      cb(false),
    );
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    const { url, server } = await serve(exampleDir, async (folder) => {
      const choice = await dialog.showOpenDialog(win, {
        properties: [folder ? "openDirectory" : "openFile"],
        filters: folder
          ? []
          : [
              {
                name: "Documents",
                extensions: ["md", "markdown", "html", "htm", "txt", "pdf"],
              },
            ],
      });
      return choice.filePaths[0];
    });
    win.on("closed", () => {
      server.close();
      app.quit();
    });
    await win.loadURL(url);
    if (process.env.NOTETOEDIT_SMOKE === "1") {
      const ok = await win.webContents.executeJavaScript(`new Promise(resolve=>{
 let tries=0
 let t=setInterval(()=>{if(document.querySelector('article h1')&&document.querySelector('#ai')){clearInterval(t);resolve(true)}
 else if(++tries>100){clearInterval(t);resolve(false)}},100)
 })`);
      console.log("Desktop reader ready:", ok);
      app.exit(ok ? 0 : 1);
    } else win.show();
  })
  .catch((e) => {
    console.error(e.message);
    app.exit(1);
  });
