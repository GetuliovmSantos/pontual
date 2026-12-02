// Criação de elementos sem innerHTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === 'onClick') node.addEventListener('click', value);
    else node.setAttribute(name, value);
  }
  node.append(...children.filter(Boolean));
  return node;
}
