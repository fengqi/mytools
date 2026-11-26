package main

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"log"
	"runtime"

	"github.com/egoist/mygo"
)

type trayApp struct {
	win   *mygo.Window
	store *Store
	tray  *mygo.Tray
}

// start creates the tray icon. It must run after the app is ready.
func (a *trayApp) start() error {
	tray, err := mygo.NewTray(mygo.TrayOptions{
		ID:             "com.example.mytools.tray",
		Icon:           trayIcon(),
		IconIsTemplate: runtime.GOOS == "darwin",
		ToolTip:        "我的小工具",
		Menu:           a.menu(),
	})
	if err != nil {
		return err
	}
	a.tray = tray
	mygo.App.OnWillQuit(func(*mygo.QuitEvent) { tray.Destroy() })
	return nil
}

func (a *trayApp) refresh() {
	if a.tray == nil {
		return
	}
	a.tray.SetMenu(a.menu())
}

// show restores the dock icon (hidden after closing to tray) and shows the
// window.
func (a *trayApp) show() {
	mygo.App.Dock.Show()
	a.win.Show()
}

func (a *trayApp) menu() *mygo.Menu {
	items := []*mygo.MenuItem{
		{Label: "打开我的小工具", Click: func(*mygo.MenuItem, *mygo.Window) { a.show() }},
		{Label: "退出", Click: func(*mygo.MenuItem, *mygo.Window) { mygo.App.Quit() }},
		mygo.Separator(),
	}
	for _, tool := range topCombined(a.store.Snapshot(), 10) {
		id := tool.ID
		items = append(items, &mygo.MenuItem{
			Label: tool.Title,
			Click: func(*mygo.MenuItem, *mygo.Window) {
				a.show()
				// Use counting and navigation happen in the frontend.
				if err := OpenTool.Emit(a.win, OpenToolPayload{ToolID: id}); err != nil {
					log.Print("open-tool: ", err)
				}
			},
		})
	}
	return mygo.NewMenu(items)
}

// trayIcon draws a 32x32 list glyph. macOS tints a black-on-transparent
// template icon to match the menu bar; other platforms keep the accent color.
func trayIcon() []byte {
	img := image.NewNRGBA(image.Rect(0, 0, 32, 32))
	ink := color.NRGBA{R: 59, G: 130, B: 246, A: 255}
	if runtime.GOOS == "darwin" {
		ink = color.NRGBA{A: 255}
	}
	for y := range 32 {
		for x := range 32 {
			dx, dy := float64(x)-15.5, float64(y)-15.5
			if dx*dx+dy*dy > 14*14 {
				continue
			}
			line := (y >= 10 && y <= 12) || (y >= 15 && y <= 17) || (y >= 20 && y <= 22)
			if line && x >= 8 && x <= 23 {
				continue
			}
			img.SetNRGBA(x, y, ink)
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		log.Printf("tray icon: %v", err)
	}
	return buf.Bytes()
}
