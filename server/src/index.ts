import { createApp } from "./app.js";
import { loadEnvFile, readConfig } from "./config.js";
import { connect } from "./db/client.js";
import { createEnsendMailer } from "./modules/email/mailer.js";

loadEnvFile();
const config = readConfig();
const { db, close } = connect(config.DATABASE_URL);
const mailer = createEnsendMailer({
  secret: config.ENSEND_SECRET,
  sender: {
    name: config.ENSEND_SENDER_NAME,
    address: config.ENSEND_SENDER_ADDRESS,
  },
});

const server = createApp({ db, mailer, config }).listen(
  config.PORT,
  (error) => {
    if (error) throw error;
    console.log(`API listening on port ${config.PORT}`);
  },
);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => server.close(() => void close()));
}
