// The docs-qa skill's width check (What to check, 7): text in a page's content area that is cut off
// or runs past the screen, outside a box that scrolls on purpose (a table or a code block). One
// function expression, for page.evaluate at each width:
//   await page.evaluate(`(${readFileSync(".claude/skills/docs-qa/scripts/overflow-scan.js", "utf8")})()`)
// It answers { width, root, pageScrollsSideways, clipped: [{ tag, text, right, hidden }] }.
() => {
  const width = document.documentElement.clientWidth;
  const root = document.querySelector("#content-area") ?? document.querySelector("main") ?? document.body;
  const scrollsX = (el) => {
    for (let a = el.parentElement; a && a !== root; a = a.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return true;
    }
    return false;
  };
  const found = [];
  for (const el of root.querySelectorAll("*")) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") continue;
    const box = el.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1 || box.right <= 0 || box.left >= width) continue;
    if (scrollsX(el) || /auto|scroll/.test(style.overflowX)) continue;
    // A block whose text is wider than it: cut off when its overflow is hidden, and when visible,
    // only once the text runs past the screen's edge (an inline code chip may stick out a few px).
    const hidden = /hidden|clip/.test(style.overflowX);
    const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== "ellipsis";
    const spills = wider && (hidden || box.left + el.scrollWidth > width + 1);
    const past = box.right > width + 1;
    if (spills || past) found.push({ tag: el.tagName.toLowerCase(), text: el.textContent.trim().slice(0, 60), right: Math.round(Math.max(box.right, box.left + el.scrollWidth)), hidden });
  }
  return { width, root: root.id || root.tagName.toLowerCase(), pageScrollsSideways: document.documentElement.scrollWidth > width + 1, clipped: found.slice(0, 20) };
}
