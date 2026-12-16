// DOM mínimo para testar o que as telas montam com ui/dom.js, sem dependência.
export function fakeDom() {
  const previous = globalThis.document;
  globalThis.document = {
    createElement: (tag) => ({
      tag, attrs: {}, on: {}, children: [],
      setAttribute(name, value) { this.attrs[name] = String(value); },
      addEventListener(name, fn) { this.on[name] = fn; },
      append(...nodes) { this.children.push(...nodes); },
    }),
  };
  const all = (nodes) => [nodes].flat().flatMap((node) => (node?.tag ? [node, ...all(node.children)] : []));
  return { all, restore: () => { globalThis.document = previous; } };
}
