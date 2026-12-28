const BITSET_VERSION = "BIT1:";
const ROLE_COUNT = 26;
const CARDS_PER_ROLE = 100;
const BYTE_LENGTH = (ROLE_COUNT * CARDS_PER_ROLE) / 8;

// 驗證角色 ID 格式（res001～res026）
function validateRoleId(roleId) {
    if (typeof roleId !== "string") {
        throw new Error(`無效的角色 ID：${roleId}`);
    }

    const roleMatch = /^res(\d{3})$/.exec(roleId);
    if (!roleMatch) {
        throw new Error(`無效的角色 ID：${roleId}`);
    }

    const roleNumber = Number(roleMatch[1]);
    if (roleNumber < 1 || roleNumber > ROLE_COUNT) {
        throw new RangeError(`角色 ID 超出編碼範圍：${roleId}`);
    }

    return roleNumber;
}

// 驗證卡片 ID 格式（no001～no100）
function validateCardId(cardId) {
    if (typeof cardId !== "string") {
        throw new Error(`無效的卡片 ID：${cardId}`);
    }

    const cardMatch = /^no(\d{3})$/.exec(cardId);
    if (!cardMatch) {
        throw new Error(`無效的卡片 ID：${cardId}`);
    }

    const cardNumber = Number(cardMatch[1]);
    if (cardNumber < 1 || cardNumber > CARDS_PER_ROLE) {
        throw new RangeError(`卡片 ID 超出編碼範圍：${cardId}`);
    }

    return cardNumber;
}

// 將 res002、no056 轉換成全域 bit 索引
function getCardIndex(roleId, cardId) {
    const roleNumber = validateRoleId(roleId);
    const cardNumber = validateCardId(cardId);

    return (roleNumber - 1) * CARDS_PER_ROLE + (cardNumber - 1);
}

// 將收藏 JSON 物件轉成 BIT1: Base64 字串
function encodeCollection(collection) {
    if (collection === null || typeof collection !== "object" || Array.isArray(collection)) {
        throw new Error("收藏資料必須是物件");
    }

    const bytes = new Uint8Array(BYTE_LENGTH);

    for (const [roleId, cards] of Object.entries(collection)) {
        const roleNumber = validateRoleId(roleId);

        if (!Array.isArray(cards)) {
            throw new Error(`${roleId} 的資料不是陣列`);
        }

        for (const cardId of cards) {
            const cardNumber = validateCardId(cardId);
            const index = (roleNumber - 1) * CARDS_PER_ROLE + (cardNumber - 1);
            const byteIndex = Math.floor(index / 8);
            const bitPosition = index % 8;

            bytes[byteIndex] |= 1 << bitPosition;
        }
    }

    // Uint8Array → Base64
    let binary = "";
    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }

    return BITSET_VERSION + btoa(binary);
}

// 將 BIT1: Base64 字串還原成收藏 JSON 物件
function decodeCollection(saved) {
    if (typeof saved !== "string" || !saved.startsWith(BITSET_VERSION)) {
        throw new Error("不是支援的 BIT1 存檔格式");
    }

    const payload = saved.slice(BITSET_VERSION.length);
    if (payload.length === 0 || payload.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) {
        throw new Error("Bitset Base64 格式不正確");
    }

    const binary = atob(payload);
    if (binary.length !== BYTE_LENGTH) {
        throw new Error(`Bitset 長度不正確：預期 ${BYTE_LENGTH} bytes，實際 ${binary.length} bytes`);
    }
    if (btoa(binary) !== payload) {
        throw new Error("Bitset Base64 編碼不標準或已損壞");
    }

    const bytes = new Uint8Array(BYTE_LENGTH);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    const collection = {};

    for (let role = 1; role <= ROLE_COUNT; role++) {
        const roleId = `res${String(role).padStart(3, "0")}`;
        collection[roleId] = [];

        for (let card = 1; card <= CARDS_PER_ROLE; card++) {
            const index = (role - 1) * CARDS_PER_ROLE + (card - 1);
            const byteIndex = Math.floor(index / 8);
            const bitPosition = index % 8;

            if ((bytes[byteIndex] & (1 << bitPosition)) !== 0) {
                collection[roleId].push(`no${String(card).padStart(3, "0")}`);
            }
        }
    }

    return collection;
}

// 依版本標記解析解密後的收藏資料（支援 BIT1: 新格式與舊版 JSON）
function decodeSavedCollection(saved) {
    if (typeof saved !== "string" || saved.length === 0) {
        throw new Error("解密後的收藏資料為空");
    }

    if (saved.startsWith(BITSET_VERSION)) {
        return decodeCollection(saved);
    }

    const parsed = JSON.parse(saved);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("舊版收藏資料格式不正確");
    }

    return parsed;
}
