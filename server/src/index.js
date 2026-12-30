const os = require("node:os");
const { createApp } = require("./app");

const PORT = Number(process.env.PORT) || 3001;
const { app, serverKeys } = createApp();

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

app.listen(PORT, "0.0.0.0", () => {
  console.log("==================================================");
  console.log("  DEMO Offline Student ID Server (Node + SQLite)  ");
  console.log("  FAKE STUDENTS & MOCK LOGIN ONLY                 ");
  console.log("==================================================");
  console.log(`Local:   http://localhost:${PORT}`);
  for (const ip of getLanIps()) {
    console.log(`Network: http://${ip}:${PORT}`);
  }
  console.log(`Server Ed25519 Public Key: ${serverKeys.publicKey}`);
});
