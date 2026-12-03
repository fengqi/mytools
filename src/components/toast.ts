let timer: number | undefined;

// showToast flashes the app's global #toast pill (styles in style.css).
export function showToast(message: string): void {
  const toast = document.querySelector<HTMLElement>("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  if (timer !== undefined) window.clearTimeout(timer);
  timer = window.setTimeout(() => toast.classList.remove("show"), 1500);
}
