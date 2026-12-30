/** @fileoverview Why an item in the inventory table can't be deleted. */

/** An item with pieces still with parties can't be deleted. */
export const RENTED_REASON = 'out on rent';
/** Not deletable until the pieces out are known: the server does not count opening stock. */
export const UNKNOWN_STOCK_REASON = "couldn't check the stock";
