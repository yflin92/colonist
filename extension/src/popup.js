// popup.js
function render() {
    chrome.storage.local.get(["players", "lastLog"], (data) => {
        const players = data.players || {};
        const lastLog = data.lastLog;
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

        if (lastLog) {
            const debugDiv = document.getElementById("debug-info");
            debugDiv.textContent = `Last: ${lastLog.text}\n(@ ${lastLog.timestamp})`;
        }
    });
}

// Auto-refresh every second
setInterval(render, 1000);
render();
