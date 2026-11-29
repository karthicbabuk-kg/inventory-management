import { db, type StockPilotDB } from '@/database/db'
import { createDefaultSettings } from '@/database/seed'
import type { AppSettings } from '@/types'
import { formatSequenceNumber } from '@/utils/format'

export type SequenceKey = keyof AppSettings['sequences']

export async function consumeNextSequence(
  key: SequenceKey,
  database: StockPilotDB = db
): Promise<string> {
  let settings = await database.settings.get('default')
  if (!settings) {
    settings = createDefaultSettings()
    await database.settings.put(settings)
  }
  const seq = settings.sequences[key]
  const formatted = formatSequenceNumber(seq)
  const updated: AppSettings = {
    ...settings,
    sequences: {
      ...settings.sequences,
      [key]: {
        ...seq,
        nextNumber: seq.nextNumber + 1,
      },
    },
    updatedAt: new Date().toISOString(),
  }
  await database.settings.put(updated)
  return formatted
}
