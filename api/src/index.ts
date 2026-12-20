import "dotenv/config";
import { app } from "./server.js";

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`Bharat Scheme Finder API listening on port ${port}`);
});
