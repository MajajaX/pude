; Adds "Open with pude" to the Explorer context menu of a file type without changing its default app.
!macro PUDE_OPEN_WITH_FILE EXTENSION
  WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\${EXTENSION}\shell\pude" "" "Open with pude"
  WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\${EXTENSION}\shell\pude" "Icon" "$INSTDIR\pude.exe,0"
  WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\${EXTENSION}\shell\pude\command" "" '$\"$INSTDIR\pude.exe$\" $\"%1$\"'
!macroend

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\Directory\shell\pude" "" "Open with pude"
  WriteRegStr SHCTX "Software\Classes\Directory\shell\pude" "Icon" "$INSTDIR\pude.exe,0"
  WriteRegStr SHCTX "Software\Classes\Directory\shell\pude\command" "" '$\"$INSTDIR\pude.exe$\" $\"%1$\"'
  WriteRegStr SHCTX "Software\Classes\Directory\Background\shell\pude" "" "Open with pude"
  WriteRegStr SHCTX "Software\Classes\Directory\Background\shell\pude" "Icon" "$INSTDIR\pude.exe,0"
  WriteRegStr SHCTX "Software\Classes\Directory\Background\shell\pude\command" "" '$\"$INSTDIR\pude.exe$\" $\"%V$\"'
  !insertmacro PUDE_OPEN_WITH_FILE ".md"
  !insertmacro PUDE_OPEN_WITH_FILE ".markdown"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey SHCTX "Software\Classes\Directory\shell\pude"
  DeleteRegKey SHCTX "Software\Classes\Directory\Background\shell\pude"
  DeleteRegKey SHCTX "Software\Classes\SystemFileAssociations\.md\shell\pude"
  DeleteRegKey SHCTX "Software\Classes\SystemFileAssociations\.markdown\shell\pude"
!macroend
