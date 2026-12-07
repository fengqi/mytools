package main

// Importing each tool package runs its registration in init.
import (
	_ "mytools/internal/tools/base64"
	_ "mytools/internal/tools/holidaycalendar"
	_ "mytools/internal/tools/htpasswd"
	_ "mytools/internal/tools/iplookup"
	_ "mytools/internal/tools/jsonformat"
	_ "mytools/internal/tools/passgen"
	_ "mytools/internal/tools/portlookup"
	_ "mytools/internal/tools/textsort"
	_ "mytools/internal/tools/timestamp"
	_ "mytools/internal/tools/urlencode"
)
