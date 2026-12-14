/**
 * Whether a browser selection belongs to a container.
 *
 * A triple click on the container's last paragraph ends the range at offset 0
 * of the element after the container, so the range's common ancestor can lie
 * outside it while the selection itself starts inside. The start is where the
 * selection began, so the container takes the selection when it holds that.
 */
export const selectionStartsIn = (container: HTMLElement, range: Range): boolean => (
  container.contains(range.startContainer)
);
