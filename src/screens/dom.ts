/** Creates an element with properties and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

/** Turns SVG source from the app itself into an element that screen readers skip. */
export function drawing(source: string): SVGElement {
  const template = document.createElement('template');
  template.innerHTML = source.trim();
  const svg = template.content.firstElementChild as SVGElement;
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

export function button(
  { className, label, onTap }: { className: string; label?: string; onTap(): void },
  ...children: (Node | string)[]
): HTMLButtonElement {
  const node = el('button', { type: 'button', className, onclick: onTap }, ...children);
  if (label !== undefined) node.setAttribute('aria-label', label);
  return node;
}
