/** Full page reload (own module so tests can replace it; jsdom's location.reload can't be spied). */
export function reloadPage(location: Pick<Location, 'reload'> = window.location): void {
  location.reload();
}
