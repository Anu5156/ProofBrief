/** The browser makes the PDF, so every script prints correctly. The page title becomes the file name. */
export function printAs(name: string) {
  const before = document.title;
  document.title = name;
  window.addEventListener("afterprint", () => { document.title = before; }, { once: true });
  window.print();
}
