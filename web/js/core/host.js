// Where does the game run? ownServer: from start.command on this computer, where server.mjs writes corrections of the city and saved games into files (api/edits, api/save).
// Anywhere else (a website) there is no such server: nothing is asked for under api/, everything the player does stays in his browser.
const name = globalThis.location?.hostname;
export const ownServer = !name || name === 'localhost' || name === '127.0.0.1' || name === '[::1]';
