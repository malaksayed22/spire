/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { WireProtocol } from '@/domain/types';

/** JSON-compatible value used to build RPC payloads. */
export type RpcValue = string | number | boolean | null | readonly RpcValue[] | { readonly [key: string]: RpcValue };

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const isRpcRecord = (value: RpcValue): value is { readonly [key: string]: RpcValue } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toXmlRpcValue = (value: RpcValue, depth: number): string => {
  const indent = '  '.repeat(depth);
  if (value === null) return `${indent}<nil/>`;
  if (typeof value === 'string') return `${indent}<string>${escapeXml(value)}</string>`;
  if (typeof value === 'number') {
    return Number.isInteger(value) ? `${indent}<int>${value}</int>` : `${indent}<double>${value}</double>`;
  }
  if (typeof value === 'boolean') return `${indent}<boolean>${value ? 1 : 0}</boolean>`;
  if (Array.isArray(value)) {
    const items = value.map((item) => `${indent}    <value>\n${toXmlRpcValue(item, depth + 3)}\n${indent}    </value>`);
    return `${indent}<array>\n${indent}  <data>\n${items.join('\n')}\n${indent}  </data>\n${indent}</array>`;
  }
  if (isRpcRecord(value)) {
    const members = Object.entries(value).map(
      ([name, member]) =>
        `${indent}  <member>\n${indent}    <name>${escapeXml(name)}</name>\n${indent}    <value>\n${toXmlRpcValue(member, depth + 3)}\n${indent}    </value>\n${indent}  </member>`,
    );
    return `${indent}<struct>\n${members.join('\n')}\n${indent}</struct>`;
  }
  return `${indent}<nil/>`;
};

const ODOO_DATABASE = 'veridian_prod';
const ODOO_USER_ID = 7;

/** An Odoo `execute_kw` call. The credential is always masked in the audit record. */
export const odooCall = (model: string, method: string, args: readonly RpcValue[], kwargs: RpcValue = {}): string => {
  const params: readonly RpcValue[] = [ODOO_DATABASE, ODOO_USER_ID, '********', model, method, args, kwargs];
  const body = params
    .map((param) => `    <param>\n      <value>\n${toXmlRpcValue(param, 4)}\n      </value>\n    </param>`)
    .join('\n');
  return `<methodCall>\n  <methodName>execute_kw</methodName>\n  <params>\n${body}\n  </params>\n</methodCall>`;
};

export const jsonCall = (method: string, params: RpcValue): string =>
  JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }, null, 2);

export type WireCall = { protocol: WireProtocol; payload: string };

export const odooWire = (model: string, method: string, args: readonly RpcValue[], kwargs?: RpcValue): WireCall => ({
  protocol: 'xml-rpc',
  payload: odooCall(model, method, args, kwargs),
});

export const jsonWire = (method: string, params: RpcValue): WireCall => ({
  protocol: 'json-rpc',
  payload: jsonCall(method, params),
});
