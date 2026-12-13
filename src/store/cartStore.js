import { persistentAtom } from '@nanostores/persistent';
import { track, productParams } from '../lib/metaPixel';

// Si el valor guardado está corrupto o tiene un formato antiguo, se descarta
// en vez de lanzar: un error aquí deja sin listeners a los botones del carrito.
function decodeCart(value) {
    try {
        const parsed = JSON.parse(value);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
        return Object.fromEntries(
            Object.entries(parsed).filter(([, item]) =>
                item && typeof item === 'object' && typeof item.name === 'string' && Number.isFinite(item.quantity)
            )
        );
    } catch {
        return {};
    }
}

// Structure: { [productId_size]: { id, name, size, price, quantity, image } }
export const cartItems = persistentAtom('cartItems', {}, {
    encode: JSON.stringify,
    decode: decodeCart
});

export function addCartItem(product, size, price, metadata = null) {
    const currentItems = cartItems.get();
    // For items with metadata, we create a unique ID to avoid merging different personalizations
    const baseId = `${product.name}-${size}`.replace(/\s+/g, '-').toLowerCase();
    const itemId = metadata ? `${baseId}-${Date.now()}` : baseId;
    
    const existingItem = currentItems[itemId];

    if (existingItem && !metadata) {
        cartItems.set({
            ...currentItems,
            [itemId]: {
                ...existingItem,
                quantity: existingItem.quantity + 1,
            }
        });
    } else {
        cartItems.set({
            ...currentItems,
            [itemId]: {
                id: itemId,
                name: product.name,
                size: size,
                price: price,
                quantity: 1,
                image: product.image ? (Array.isArray(product.image) ? product.image[0] : product.image) : null,
                metadata: metadata
            }
        });
    }

    // Meta Pixel: todos los "agregar al carro" del sitio pasan por aquí.
    track('AddToCart', productParams(product.name, price));
}

export function removeCartItem(itemId) {
    const currentItems = cartItems.get();
    const { [itemId]: _, ...rest } = currentItems;
    cartItems.set(rest);
}

export function decreaseCartItem(itemId) {
    const currentItems = cartItems.get();
    const existingItem = currentItems[itemId];

    if (existingItem) {
        if (existingItem.quantity > 1) {
            cartItems.set({
                ...currentItems,
                [itemId]: {
                    ...existingItem,
                    quantity: existingItem.quantity - 1,
                }
            });
        } else {
            removeCartItem(itemId);
        }
    }
}

export function clearCart() {
    cartItems.set({});
}
