import { createMaccmsScraper } from '@/providers/sources/maccms';

/**
 * Feifan (ffzy) is a standard appleCMS `provide/vod` resource station,
 * so it is simply an instance of the generic maccms scraper.
 */
export const ffzyScraper = createMaccmsScraper({
  id: 'ffzy',
  name: 'Feifan (ffzy)',
  baseUrl: 'https://api.ffzyapi.com/api.php/provide/vod/',
  rank: 85,
});
