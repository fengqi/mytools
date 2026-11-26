package main

import (
	"log"
	"sync/atomic"

	"github.com/egoist/mygo"
)

func main() {
	store := NewStore()
	box := &Toolbox{store: store}
	mygo.Bind(box)

	// App.Quit closes windows too; let that close pass through so quitting
	// is not turned into "hide to tray" by the window's OnClose handler.
	var quitting atomic.Bool
	mygo.App.OnBeforeQuit(func(*mygo.QuitEvent) { quitting.Store(true) })
	mygo.App.OnQuitCanceled(func() { quitting.Store(false) })
	mygo.App.OnWindowAllClosed(func() {})

	mygo.App.WhenReady(func() {
		win := mygo.NewWindow(mygo.WindowOptions{
			Title:           "我的小工具",
			Width:           960,
			Height:          640,
			MinWidth:        480,
			MinHeight:       360,
			BackgroundColor: "light-dark(#f6f7f9, #0f1115)", // the page's --bg in src/style.css
			StateKey:        "main",
			URL:             "/",
		})
		win.OnClose(func(e *mygo.CloseEvent) {
			if quitting.Load() {
				return
			}
			e.PreventDefault()
			win.Hide()
			// macOS: the dock icon would stay and clicking it can't wake the
			// hidden window, so remove it too; Dock.Show restores it on reopen.
			mygo.App.Dock.Hide()
		})

		tray := &trayApp{win: win, store: store}
		if err := tray.start(); err != nil {
			log.Print("tray: ", err)
		} else {
			box.onStateChanged = tray.refresh
		}
	})

	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}
