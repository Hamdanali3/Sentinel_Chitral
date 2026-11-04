import type { ChatCompletionTool } from 'groq-sdk/resources/chat/completions';

export const SENTINEL_TOOLS: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'corridor_safety_check',
      description: 'Check real-time travel safety, glacial flood risk level (Safe, Watch, Warning, Danger), confidence score, and road status for any Chitral valley.',
      parameters: {
        type: 'object',
        properties: {
          valley_id: { type: 'string', description: 'Valley ID ("1" to "8") or omit for all' },
          valley_name: {
            type: 'string',
            enum: ['Bumburet', 'Rumbur', 'Birir', 'Reshun', 'Mastuj', 'Yarkhun', 'Torkhow', 'Golain'],
            description: 'Fuzzy or exact valley name'
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'glacier_telemetry',
      description: 'Get high-altitude glaciological telemetry: lake area (ha), elevation (m), mass balance (m.w.e), ice velocity (m/yr), and threat level for major glaciers.',
      parameters: {
        type: 'object',
        properties: {
          glacier_id: {
            type: 'string',
            enum: ['Chiantar', 'TirichMir', 'Darkot', 'Bumburet', 'Golain']
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'satellite_passes',
      description: 'Fetch recent Copernicus Sentinel-2 (Band 3 Green & Band 8 NIR) and Landsat-9 MSI satellite passes, NDWI water index readings, and thermal anomaly forecasts.',
      parameters: {
        type: 'object',
        properties: {
          range_hours: { type: 'integer', description: 'Window in hours (e.g. 24, 72)' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'historical_flood_archive',
      description: 'Retrieve documented ground-truth disaster records for comparison (e.g., 2015 Reshun disaster, 2019 Golen Gol outburst, or 2021-2024 heatwave surge cycle).',
      parameters: {
        type: 'object',
        properties: {
          event: { type: 'string', enum: ['reshun_2015', 'golain_2019', 'thermal_surge_2024'] }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'navigate_targets',
      description: 'Generate verified deep links to Sentinel Chitral pages (/ , /glaciers, /about, /subscribe, /admin/dashboard).',
      parameters: {
        type: 'object',
        properties: {
          route: { type: 'string', enum: ['/', '/glaciers', '/about', '/subscribe', '/admin/dashboard'] },
          label: { type: 'string' }
        },
        required: ['route', 'label']
      }
    }
  }
];
