// popup.js
function render() {
    chrome.storage.local.get("players", (data) => {
        const players = data.players || {};
        const tbody = document.getElementById("table-body");
        tbody.innerHTML = "";

        Object.keys(players).forEach(name => {
            const p = players[name];
            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${name}</td>
                <td>${p.lumber}</td>
                <td>${p.brick}</td>
                <td>${p.wool}</td>
                <td>${p.grain}</td>
                <td>${p.ore}</td>
            `;
            tbody.appendChild(row);
        });
    });
}

// Auto-refresh every second
setInterval(render, 1000);
render();
