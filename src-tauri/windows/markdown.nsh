; Register an Open With candidate for the current user. Windows owns the
; default handler. Never write .md's default value or Explorer's UserChoice.
!define KMARK_MD_PROGID "kMark.Markdown.1"
!define KMARK_MD_CLASS "Software\Classes\${KMARK_MD_PROGID}"
!define KMARK_MD_CHOICES "Software\Classes\.md\OpenWithProgids"

!macro NSIS_HOOK_POSTINSTALL
  ClearErrors
  WriteRegStr HKCU "${KMARK_MD_CLASS}" "" "kMark Markdown Document"
  WriteRegStr HKCU "${KMARK_MD_CLASS}\DefaultIcon" "" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  WriteRegStr HKCU "${KMARK_MD_CLASS}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  IfErrors kmark_md_install_done
  WriteRegStr HKCU "${KMARK_MD_CHOICES}" "${KMARK_MD_PROGID}" ""
  ; SHCNE_ASSOCCHANGED, SHCNF_IDLIST, NULL, NULL.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
kmark_md_install_done:
  ClearErrors
!macroend

; Keep the association if the running-app prompt cancels removal.
!macro NSIS_HOOK_POSTUNINSTALL
  ; An older uninstaller must leave a newer installation's registration intact.
  Push $0
  ReadRegStr $0 HKCU "${KMARK_MD_CLASS}\shell\open\command" ""
  StrCmp $0 '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"' 0 kmark_md_uninstall_done
  DeleteRegValue HKCU "${KMARK_MD_CHOICES}" "${KMARK_MD_PROGID}"
  DeleteRegKey HKCU "${KMARK_MD_CLASS}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
kmark_md_uninstall_done:
  Pop $0
  ClearErrors
!macroend
