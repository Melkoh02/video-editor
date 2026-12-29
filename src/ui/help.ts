export const HELP_ID = 'shortcuts'

export function toggleHelp() {
  const dialog = document.getElementById(HELP_ID) as HTMLDialogElement | null
  if (dialog?.open) dialog.close()
  else dialog?.showModal()
}
