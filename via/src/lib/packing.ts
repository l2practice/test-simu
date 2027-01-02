import type { Activity, PackingItem, Trip, WeatherData } from './types'
import { daysBetween } from './time'
import { fold } from './match'

export type PackDraft = Pick<PackingItem, 'name' | 'quantity' | 'category' | 'bag'> & { why: string }

/** Rule-based packing suggestions. Works offline and without AI; every line says why it is there. */
export function suggestPacking(trip: Trip, acts: Activity[], w: WeatherData | null, have: PackingItem[], lang: 'en' | 'vi'): PackDraft[] {
  const L = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const days = daysBetween(trip.startDate, trip.endDate) + 1
  const wear = Math.min(days, 7)
  const inTrip = w?.daily.filter((d) => d.date >= trip.startDate && d.date <= trip.endDate) ?? []
  const min = inTrip.length ? Math.min(...inTrip.map((d) => d.min)) : w?.climate?.min ?? null
  const max = inTrip.length ? Math.max(...inTrip.map((d) => d.max)) : w?.climate?.max ?? null
  const wet = inTrip.length ? inTrip.some((d) => d.rain >= 50) : w?.climate ? w.climate.wetDays / w.climate.days > 0.25 : false
  const basis = inTrip.length ? L('forecast', 'dự báo') : L('last year, same dates', 'cùng kỳ năm trước')
  const out: PackDraft[] = []
  const add = (en: string, vi: string, category: PackDraft['category'], bag: PackDraft['bag'], why: string, quantity = 1) => out.push({ name: L(en, vi), quantity, category, bag, why })
  const abroad = trip.homeTimeZone !== trip.timeZone || trip.currency !== trip.homeCurrency
  const forDays = L(`${days} days`, `${days} ngày`)
  if (abroad) {
    add('Passport', 'Hộ chiếu', 'essentials', 'personal', L('International trip', 'Đi nước ngoài'))
    add('Travel adapter', 'Ổ cắm chuyển đổi', 'electronics', 'carryon', L('Check the plug type', 'Kiểm tra loại ổ cắm'))
    add(`Cash (${trip.currency})`, `Tiền mặt (${trip.currency})`, 'essentials', 'personal', L('First day, transit', 'Ngày đầu, đi lại'))
  }
  add('Phone charger', 'Sạc điện thoại', 'electronics', 'carryon', L('Always', 'Luôn cần'))
  add('Power bank', 'Pin dự phòng', 'electronics', 'carryon', L('Cabin only: not allowed in checked bags', 'Chỉ được mang xách tay'))
  add('Underwear', 'Đồ lót', 'clothes', 'checked', forDays, wear + 1)
  add('Socks', 'Tất', 'clothes', 'checked', forDays, wear + 1)
  add('T-shirts', 'Áo thun', 'clothes', 'checked', forDays, Math.ceil(wear * 0.7))
  add('Trousers', 'Quần dài', 'clothes', 'checked', forDays, Math.ceil(wear / 3))
  add('Toothbrush & toothpaste', 'Bàn chải & kem đánh răng', 'toiletries', 'carryon', L('Always', 'Luôn cần'))
  add('Personal medication', 'Thuốc cá nhân', 'medication', 'carryon', L('Keep it with you', 'Nên mang theo người'))
  if (min !== null && min <= 12) {
    add('Warm jacket', 'Áo khoác ấm', 'clothes', 'carryon', L(`Down to ${min}° (${basis})`, `Thấp nhất ${min}° (${basis})`))
    add('Sweater', 'Áo len', 'clothes', 'checked', L(`Down to ${min}°`, `Thấp nhất ${min}°`), 2)
  }
  if (min !== null && min <= 3) {
    add('Thermal layers', 'Áo giữ nhiệt', 'clothes', 'checked', L(`Near or below freezing (${basis})`, `Gần hoặc dưới 0° (${basis})`), 3)
    add('Gloves, hat & scarf', 'Găng tay, mũ & khăn', 'clothes', 'carryon', L(`Down to ${min}°`, `Thấp nhất ${min}°`))
    add('Shoes with grip', 'Giày chống trượt', 'clothes', 'checked', L('Snow or ice possible', 'Có thể có tuyết, băng'))
  }
  if (max !== null && max >= 27) { add('Sunscreen', 'Kem chống nắng', 'toiletries', 'checked', L(`Up to ${max}° (${basis})`, `Cao nhất ${max}° (${basis})`)); add('Hat', 'Mũ', 'clothes', 'carryon', L(`Up to ${max}°`, `Cao nhất ${max}°`)) }
  if (wet) add('Compact umbrella', 'Ô gấp', 'accessories', 'carryon', L(`Rain likely (${basis})`, `Khả năng có mưa (${basis})`))
  const outdoor = acts.filter((a) => a.outdoor).length
  if (outdoor >= 2) add('Comfortable walking shoes', 'Giày đi bộ', 'clothes', 'carryon', L(`${outdoor} outdoor activities`, `${outdoor} hoạt động ngoài trời`))
  if (acts.some((a) => /onsen|beach|pool|biển|hồ bơi/i.test(`${a.title} ${a.notes ?? ''}`))) add('Swimwear / small towel', 'Đồ bơi / khăn nhỏ', 'clothes', 'checked', L('Onsen or beach on the plan', 'Lịch trình có onsen hoặc biển'))
  const owned = have.map((h) => fold(h.name))
  return out.filter((d) => !owned.some((o) => o.includes(fold(d.name)) || fold(d.name).includes(o)))
}
