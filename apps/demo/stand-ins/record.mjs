// Build-time only. Record the migrations and synthetic fixtures from a brand-new embedded database.
// No connection string, row from a live server, or user-supplied request is a source of statements.
import { writeFileSync } from 'node:fs';
import { Client } from './pg.mjs';

class RecordingClient extends Client {
  async connect() {
    if (!process.env.DEMO_DATABASE || process.env.DATABASE_URL !== 'postgres://demo/demo')
      throw Error('Only the isolated demo build can record fixtures');
    await super.connect();
    const commands = [];
    const execute = this.query;
    const close = this.end;
    this.query = async (text, values = []) => {
      const result = await execute(text, values);
      commands.push([text, values]);
      return result;
    };
    this.end = async () => {
      await close();
      writeFileSync(process.env.DEMO_RECORD, JSON.stringify(commands), { flag: 'wx' });
    };
  }
}
export default { Client: RecordingClient };
