// src/content.js
console.log("Colonist Resource Tracker Started");

// State
const players = {
    // "Username": { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0, total: 0 }
};

// Resources Enum
const RESOURCES = ["lumber", "brick", "wool", "grain", "ore"];

// Selectors (These might need adjustment based on the actual DOM)
// Documentation suggests looking for the chat/log container.
// Based on typical structure, it might be #game-log-text or similar.
// We will need to inspect the page to get the exact selector.
// For now, we'll try to find common containers.

let logObserver = null;

function detectLogContainer() {
    // Try to find the log container.
    // Common IDs seen in other projects: #game-log-text, #chat_area, .log_messages
    const possibleSelectors = ["#game-log-text", "#chat-container", ".message_post"];

    // For now, let's assume we can attach to the body and watch for specific log nodes adding up
    // But better to be specific.
    // Let's implement a poller to find the element.
    const interval = setInterval(() => {
        const logContainer = document.getElementById("game-log-text") || document.querySelector(".game-log");
        // Note: I don't have the exact ID from a live session, so I will add a fallback to log what I see if I can't find it.

        if (logContainer) {
            console.log("Log container found:", logContainer);
            clearInterval(interval);
            startObserving(logContainer);
        }
    }, 1000);
}

function startObserving(targetNode) {
    const config = { childList: true, subtree: true, characterData: true };

    const callback = (mutationList, observer) => {
        for (const mutation of mutationList) {
            if (mutation.type === "childList") {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        console.log("New Log Node HTML:", node.innerHTML); // DEBUG: Inspection
                        // Parse the content (text + html for images)
                        parseLogNode(node);
                    }
                });
            }
        }
    };

    logObserver = new MutationObserver(callback);
    logObserver.observe(targetNode, config);
}

function parseLogLine(text) {
    if (!text) return;
    text = text.trim();
    // console.log("New Log Line:", text); // Debugging

    // --- PARSING LOGIC START ---

    // 1. Initial Resources / You received ...
    if (text.includes("received")) {
        // "You received 1 Brick"
        // "PlayerName received 1 Lumber"
        handleReceived(text);
    }

    // 2. Dice rolls (implied production)
    // Colonist logs often say "hit 8. User1 got 1 brick. User2 got 1 wool." or simplified "User1 got 1 brick"
    // We need to catch "got" or "received" for production.
    else if (text.includes("got")) {
        handleReceived(text);
    }

    // 3. Trading - REMOVED for 1v1
    // else if (text.includes("traded")) {
    //    handleTrade(text);
    // }

    // 4. Robber / Stole
    // "You stole 1 Wool from PlayerName"
    // "PlayerName stole 1 Brick from You"
    else if (text.includes("stole")) {
        handleSteal(text);
    }

    // 5. Building / Buying (Spending)
    // "You built a Road" (Cost: 1 Brick, 1 Lumber)
    // "PlayerName built a Settlement" (Cost: 1 Brick, 1 Lumber, 1 Wool, 1 Grain)
    else if (text.includes("built") || text.includes("bought")) {
        handleSpending(text);
    }

    // 6. Bank / Maritime Trade
    // "You gave bank 4 Lumber for 1 Brick"
    else if (text.includes("gave bank")) {
        handleBankTrade(text);
    }

    // --- PARSING LOGIC END ---

    // Debug: Save last parsed line
    chrome.storage.local.set({
        lastLog: {
            text: text,
            timestamp: new Date().toISOString()
        }
    });

    updateUI();
}

function parseLogNode(node) {
    // If the game uses images, innerText might be "You received 1 "
    // We need to reconstruct the text with resource names from images.

    let text = node.innerText.trim();

    // Check for images and append their alt or src hint to the text for parsing
    const images = node.querySelectorAll('img');
    if (images.length > 0) {
        // Attempt to replace image tags with their textual representation for easier regex parsing
        // Example: <img src=".../card_brick.png"> -> "Brick"

        // precise mapping requires knowing exact src/class. 
        // For now, let's just log what we find to help the user debug.
        console.log("Images found in log:", images);

        // Heuristic: cloning the node to manipulate it without affecting DOM
        const clone = node.cloneNode(true);
        const cloneImages = clone.querySelectorAll('img');
        cloneImages.forEach(img => {
            let resName = "UnknownResource";
            const src = img.src.toLowerCase();
            const alt = img.alt ? img.alt.toLowerCase() : "";

            if (src.includes("lumber") || alt.includes("lumber") || src.includes("wood")) resName = "Lumber";
            else if (src.includes("brick") || alt.includes("brick") || src.includes("clay")) resName = "Brick";
            else if (src.includes("wool") || alt.includes("wool") || src.includes("sheep")) resName = "Wool";
            else if (src.includes("grain") || alt.includes("grain") || src.includes("wheat")) resName = "Grain";
            else if (src.includes("ore") || alt.includes("ore") || src.includes("rock")) resName = "Ore";
            else if (src.includes("card")) resName = "Card"; // Generic card back?

            // Replace img with text
            const textNode = document.createTextNode(" " + resName + " ");
            img.parentNode.replaceChild(textNode, img);
        });
        text = clone.innerText.trim();
        console.log("Synthesized Text:", text);
    }

    parseLogLine(text);
}

// Regex Helpers
// "User received 1 Brick"
const REGEX_RECEIVED = /^(.+) (?:received|got) (\d+) (.+)$/i;
// const REGEX_TRADE = ...; removed
const REGEX_STOLE_YOU = /^You stole (\d+) (.+) from (.+)$/i;
const REGEX_STOLE_FROM_YOU = /^(.+) stole (\d+) (.+) from You$/i;
const REGEX_BANK = /^(.+) gave bank (\d+) (.+) for (\d+) (.+)$/i;

// Costs
const COSTS = {
    "Road": { brick: 1, lumber: 1 },
    "Settlement": { brick: 1, lumber: 1, wool: 1, grain: 1 },
    "City": { ore: 3, grain: 2 },
    "Development Card": { ore: 1, wool: 1, grain: 1 }
};


function handleReceived(text) {
    // "You received 1 Brick"
    // Need to handle commas: "You received 1 Brick, 1 Lumber"
    // This simple regex won't handle multiple items well. 
    // We might need to split by comma.

    const parts = text.split(" received "); // or " got "
    if (parts.length < 2) return;

    const player = parts[0];
    const resourcesPart = parts[1]; // "1 Brick, 2 Lumber"

    const resources = parseResourcesString(resourcesPart);
    updatePlayerState(player, resources, 1);
}

// function handleTrade(text) { ... } removed for 1v1 scope

function handleSteal(text) {
    // "You stole 1 Wool from Bot"
    let match = text.match(REGEX_STOLE_YOU);
    if (match) {
        const [_, qty, res, victim] = match;
        updatePlayerState("You", { [normalizeRes(res)]: parseInt(qty) }, 1);
        updatePlayerState(victim, { [normalizeRes(res)]: parseInt(qty) }, -1);
        return;
    }

    // "Bot stole 1 Brick from You"
    match = text.match(REGEX_STOLE_FROM_YOU);
    if (match) {
        const [_, thief, qty, res] = match;
        updatePlayerState(thief, { [normalizeRes(res)]: parseInt(qty) }, 1);
        updatePlayerState("You", { [normalizeRes(res)]: parseInt(qty) }, -1);
        return;
    }
}

function handleSpending(text) {
    // "User built a Road"
    // "User bought a Development Card"

    // Identify player
    let player = "You";
    let action = text;
    if (!text.startsWith("You")) {
        const split = text.split(" ");
        player = split[0]; // Simple assumption, might break with multi-word names
        action = text.substring(player.length).trim();
    }

    if (action.includes("built a Road")) applyCost(player, COSTS.Road);
    if (action.includes("built a Settlement")) applyCost(player, COSTS.Settlement);
    if (action.includes("built a City")) applyCost(player, COSTS.City);
    if (action.includes("bought a Development Card")) applyCost(player, COSTS["Development Card"]);
}

function handleBankTrade(text) {
    const match = text.match(REGEX_BANK);
    if (match) {
        const [_, player, q1, r1, q2, r2] = match;
        updatePlayerState(player, { [normalizeRes(r1)]: parseInt(q1) }, -1);
        updatePlayerState(player, { [normalizeRes(r2)]: parseInt(q2) }, 1);
    }
}

function applyCost(player, costObj) {
    updatePlayerState(player, costObj, -1);
}

function parseResourcesString(str) {
    // "1 Brick, 2 Lumber"
    const result = {};
    const parts = str.split(",");
    parts.forEach(p => {
        p = p.trim();
        // match number and name
        const match = p.match(/(\d+)\s+(.+)/);
        if (match) {
            result[normalizeRes(match[2])] = parseInt(match[1]);
        }
    });
    return result;
}

function normalizeRes(r) {
    r = r.toLowerCase().trim();
    if (r.startsWith("lumber") || r.startsWith("wood")) return "lumber";
    if (r.startsWith("brick") || r.startsWith("clay")) return "brick";
    if (r.startsWith("wool") || r.startsWith("sheep")) return "wool";
    if (r.startsWith("grain") || r.startsWith("wheat")) return "grain";
    if (r.startsWith("ore") || r.startsWith("rock")) return "ore";
    return r; // fallback
}

function updatePlayerState(player, resources, multiplier = 1) {
    if (!players[player]) {
        players[player] = { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
    }

    for (const [res, qty] of Object.entries(resources)) {
        if (players[player][res] !== undefined) {
            players[player][res] += (qty * multiplier);
            if (players[player][res] < 0) players[player][res] = 0; // Integrity check
        }
    }

    // Save to storage
    chrome.storage.local.set({ players: players });
}

function updateUI() {
    // This would send a message to the popup or update the injected UI
    console.log("Current State:", players);
}

// Start
detectLogContainer();
