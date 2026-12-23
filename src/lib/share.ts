export function canShareFile(file: File): boolean {
  try {
    return !!navigator.canShare && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function shareFile(file: File, title: string): Promise<"shared" | "cancelled" | "failed"> {
  try {
    await navigator.share({ files: [file], title });
    return "shared";
  } catch (e) {
    return (e as DOMException)?.name === "AbortError" ? "cancelled" : "failed";
  }
}

/** For WhatsApp Web: the picture goes to the clipboard, ready to paste in the chat. */
export async function copyImage(file: File): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ [file.type]: file })]);
    return true;
  } catch {
    return false;
  }
}

/** Prints one picture and nothing else of the page. false when this browser can't print (Instagram's). */
export async function printImage(src: string): Promise<boolean> {
  if (typeof window.print !== "function") return false;
  document.querySelector(".print-sheet")?.remove();
  const img = new Image();
  img.className = "print-sheet";
  img.alt = "";
  img.src = src;
  document.body.append(img);
  try {
    await img.decode();
    // iPhone can say "afterprint" while it is still preparing the page, so clean up late
    addEventListener("afterprint", () => setTimeout(() => img.remove(), 30_000), { once: true });
    window.print();
    return true;
  } catch {
    img.remove();
    return false;
  }
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
