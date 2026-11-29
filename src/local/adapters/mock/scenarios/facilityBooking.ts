/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { approvalBlock, citation, createId, textBlock } from '../blocks';
import { roomsByOffice } from '../data/assets';
import { jsonWire } from '../payloads';
import { findOfficeInPrompt } from '../resolveRequest';
import type { Scenario, ScenarioInput } from '../types';

const SLOT_START = '2026-12-01T09:00:00.000Z';
const SLOT_END = '2026-12-01T10:00:00.000Z';
const DEFAULT_OFFICE = 'Dubai';

const resolveOffice = (input: ScenarioInput): string => {
  const wanted = input.params.office ?? findOfficeInPrompt(input.prompt) ?? DEFAULT_OFFICE;
  return roomsByOffice[wanted] ? wanted : DEFAULT_OFFICE;
};

/**
 * Returns a block of kind `facility_booking`, which the client has no built-in component for.
 * It exists to exercise the block registry and its generic fallback.
 */
export const facilityBooking: Scenario = {
  id: 'facility-booking',
  title: 'Meeting room booking',
  expects: 'facility_booking',
  wrapSteps: true,

  steps: (input) => {
    const office = resolveOffice(input);
    return [
      {
        label: 'Querying Facility Mgmt MCP',
        durationMs: 650,
        source: 'odoo-erp',
        call: {
          tool: 'facility-mgmt',
          operation: 'facility.rooms.availability',
          ...jsonWire('facility.rooms.availability', { office, start: SLOT_START, end: SLOT_END, min_capacity: 6 }),
        },
      },
      { label: 'Checking room capacity', durationMs: 400, source: null, call: null },
    ];
  },

  respond: (input) => {
    const office = resolveOffice(input);
    const room = roomsByOffice[office] ?? roomsByOffice[DEFAULT_OFFICE];
    if (!room) return { blocks: [textBlock('No rooms are available.')], citations: [], followUps: [] };

    return {
      blocks: [
        textBlock(`\`${room.room}\` in ${office} is free on Tue 1 December from 09:00 to 10:00 UTC. I am holding it for you. Nothing is booked until you approve.`),
        {
          id: createId('blk'),
          kind: 'facility_booking',
          room: room.room,
          building: room.building,
          start: SLOT_START,
          end: SLOT_END,
          capacity: room.capacity,
          status: 'held',
        },
        approvalBlock({
          title: `Book ${room.room}`,
          summary: `Confirm the hold on ${room.room} for Tue 1 December, 09:00 to 10:00 UTC.`,
          risk: 'standard',
          facts: [
            { label: 'Room', value: room.room },
            { label: 'Building', value: room.building },
            { label: 'Starts', value: SLOT_START },
            { label: 'Ends', value: SLOT_END },
            { label: 'Capacity', value: String(room.capacity) },
          ],
          confirmLabel: 'Confirm booking',
          call: {
            tool: 'facility-mgmt',
            operation: 'facility.booking.create',
            ...jsonWire('facility.booking.create', { room: room.room, start: SLOT_START, end: SLOT_END, hold: false }),
          },
        }),
      ],
      citations: [
        citation(input, {
          sourceId: 'odoo-erp',
          system: 'Facilities Booking',
          title: `${room.room} calendar`,
          reference: `ROOM-${office.toUpperCase()}-01`,
          path: `facilities/rooms/${office.toLowerCase()}`,
          claim: `${room.room} is free on 1 December from 09:00 to 10:00 UTC and seats ${room.capacity}.`,
        }),
      ],
      followUps: [],
    };
  },
};
