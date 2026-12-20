/* Minecraft Java 版官方语言列表（按 1.20.1 资源索引里的 minecraft/lang/*.json，共 144 个 locale） */
export const MC_LANGUAGES = [
  'af_za', 'ar_sa', 'ast_es', 'az_az', 'ba_ru', 'bar', 'be_by', 'be_latn', 'bg_bg', 'br_fr',
  'brb', 'bs_ba', 'ca_es', 'cbk_zam', 'cs_cz', 'cv_cu', 'cy_gb', 'da_dk', 'de_at', 'de_ch',
  'de_de', 'el_gr', 'en_au', 'en_ca', 'en_gb', 'en_nz', 'en_pt', 'en_ud', 'en_us', 'enp',
  'enws', 'eo_uy', 'es_ar', 'es_cl', 'es_ec', 'es_es', 'es_mx', 'es_uy', 'es_ve', 'esan',
  'et_ee', 'eu_es', 'fa_ir', 'fi_fi', 'fil_ph', 'fo_fo', 'fr_ca', 'fr_ch', 'fr_fr', 'fra_de',
  'fur_it', 'fy_nl', 'ga_ie', 'gd_gb', 'gl_es', 'go_fr', 'got_de', 'hal_ua', 'haw_us', 'he_il',
  'hi_in', 'hn_no', 'hr_hr', 'hu_hu', 'hy_am', 'id_id', 'ig_ng', 'io_en', 'is_is', 'isv',
  'it_it', 'ja_jp', 'jbo_en', 'jv_id', 'ka_ge', 'kk_kz', 'kn_in', 'ko_kr', 'ksh', 'kw_gb',
  'ky_kg', 'la_la', 'lb_lu', 'li_li', 'lmo', 'lo_la', 'lol_us', 'lt_lt', 'lv_lv', 'lzh',
  'mk_mk', 'mn_mn', 'ms_my', 'mt_mt', 'nah', 'nds_de', 'nl_be', 'nl_nl', 'nn_no', 'no_no',
  'oc_fr', 'ovd', 'pl_pl', 'pls', 'pt_br', 'pt_pt', 'qcb_es', 'qid', 'qya_aa', 'ro_ro',
  'rpr', 'ru_ru', 'ry_ua', 'sah_sah', 'se_no', 'sk_sk', 'sl_si', 'so_so', 'sq_al', 'sr_cs',
  'sr_sp', 'sv_se', 'sxu', 'szl', 'ta_in', 'th_th', 'tl_ph', 'tlh_aa', 'tok', 'tr_tr',
  'tt_ru', 'tzo_mx', 'uk_ua', 'uz_uz', 'val_es', 'vec_it', 'vi_vn', 'vp_vl', 'vro', 'yi_de',
  'yo_ng', 'zh_cn', 'zh_hk', 'zh_tw', 'zlm_arab',
]

/* Intl.DisplayNames 无法识别的特殊/玩笑/人造语言，用 Minecraft 语言菜单里的显示名 */
const SPECIAL_NAMES = {
  zh_cn: '中国大陆',
  zh_hk: '中国香港',
  zh_tw: '中国台湾',
  en_ud: 'English (Upside Down)',
  enp: 'English (Puritan)',
  enws: 'English (Shakespearean)',
  lol_us: 'LOLCAT',
  tlh_aa: 'Klingon (US)',
  qya_aa: 'Quenya',
  got_de: 'Gothic',
  lzh: '文言（華夏）',
  lmo: 'Lombard',
  rpr: 'Русский (дореформенный)',
  isv: 'Medžuslovjanski',
  qid: 'Quenya (Fandom)',
  qcb_es: 'Español (Andalucía)',
  vp_vl: 'Vlaams',
  brb: 'Brabantian',
  ovd: 'Elfdalian',
  sxu: 'Upper Saxon',
  bar: 'Bavarian',
  nds_de: 'Low German',
  tok: 'Toki Pona',
  jbo_en: 'Lojban',
}

const RTL_LANGS = new Set(['ar_sa', 'he_il', 'fa_ir', 'zlm_arab', 'qid'])

/* 已有词典的语言（locales/*.js + extra-*.js）；其余语言回退显示英文，下拉里会标注「未翻译」 */
export const TRANSLATED_LANGS = new Set([
  'zh_cn', 'zh_tw', 'zh_hk', 'en_us', 'ja_jp', 'ko_kr', 'de_de', 'fr_fr', 'es_es', 'ru_ru',
  'pt_br', 'it_it', 'nl_nl', 'pl_pl', 'tr_tr', 'uk_ua', 'vi_vn', 'th_th', 'ar_sa', 'he_il',
  'id_id', 'ms_my', 'hi_in', 'cs_cz', 'sv_se', 'da_dk', 'fi_fi', 'no_no', 'el_gr', 'hu_hu',
])

export function isTranslated(code) {
  return TRANSLATED_LANGS.has(String(code || ''))
}

export function isRtl(code) {
  return RTL_LANGS.has(String(code || ''))
}

export function langLabel(code, uiLang = 'zh_cn') {
  const c = String(code || '')
  if (SPECIAL_NAMES[c]) return SPECIAL_NAMES[c]
  const locale = c.replace('_', '-')
  try {
    const dn = new Intl.DisplayNames([String(uiLang || 'zh_cn').replace('_', '-'), 'en'], { type: 'language' })
    const name = dn.of(locale)
    if (name && name.toLowerCase() !== locale.toLowerCase() && name !== c) return name
  } catch {}
  return c
}