import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export default function ConfirmTaken({ open, onOpenChange, onConfirm, partial }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-2xl">{partial ? "確定記錄勾選的藥物嗎？" : "您確定已經完成本次用藥嗎？"}</AlertDialogTitle>
          <AlertDialogDescription className="text-lg">確認後會同步到所有已授權的裝置與家人。如果按錯，可以在用藥紀錄中更正。</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-3">
          <AlertDialogCancel className="min-h-[60px] rounded-2xl text-lg">再想一下</AlertDialogCancel>
          <AlertDialogAction className="min-h-[60px] rounded-2xl bg-ok text-lg" onClick={onConfirm}>是，我已經吃好了</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
