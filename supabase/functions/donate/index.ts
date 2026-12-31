import { handle } from './handler.ts'

Deno.serve((req) => handle(req, (name) => Deno.env.get(name)))
