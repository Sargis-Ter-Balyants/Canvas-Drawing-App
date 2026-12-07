export function get<T extends HTMLElement = HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing interface element: ${id}`);
  return node as T;
}

export const input = (id: string) => get<HTMLInputElement>(id);
export const select = (id: string) => get<HTMLSelectElement>(id);
export const button = (id: string) => get<HTMLButtonElement>(id);
export const dialog = (id: string) => get<HTMLDialogElement>(id);
export const on = (
  id: string,
  event: string,
  callback: (event: Event) => void,
) => get(id).addEventListener(event, callback);
export const click = (id: string, action: () => unknown) =>
  on(id, "click", () => void action());
export const show = (id: string, visible: boolean) => {
  get(id).hidden = !visible;
};

export function showDialog(id: string) {
  const element = dialog(id);
  element.returnValue = "cancel";
  element.showModal();
  return element;
}

export function ask(id: string) {
  const element = showDialog(id);
  return new Promise<string>((resolve) =>
    element.addEventListener("close", () => resolve(element.returnValue), {
      once: true,
    }),
  );
}

export function updateRange(id: string, unit = "%") {
  const element = input(id),
    value = Number(element.value);
  get(`${id}-value`).textContent = `${value}${unit}`;
  element.style.setProperty(
    "--range",
    `${((value - Number(element.min)) / (Number(element.max) - Number(element.min))) * 100}%`,
  );
  return value;
}
