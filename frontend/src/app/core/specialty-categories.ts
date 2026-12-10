import { Specialty } from '../models/specialty';

export const SPECIALTY_CATEGORY_ORDER = [
  'Clínicas Básicas y Medicina Interna',
  'Especialidades Clínicas',
  'Especialidades Quirúrgicas',
  'Especialidades Gineco-Obstétricas',
  'Especialidades Pediátricas',
  'Servicios Centrales y Apoyo',
] as const;

export const SPECIALTY_CATEGORY_OTHER = 'Otras';

export type SpecialtyCategoryOption =
  (typeof SPECIALTY_CATEGORY_ORDER)[number] | typeof SPECIALTY_CATEGORY_OTHER;

export const SPECIALTY_CATEGORY_OPTIONS: SpecialtyCategoryOption[] = [
  ...SPECIALTY_CATEGORY_ORDER,
  SPECIALTY_CATEGORY_OTHER,
];

export interface SpecialtyGroup {
  category: string;
  items: Specialty[];
}

export function groupSpecialtiesByCategory(
  specialties: Specialty[],
  options?: { activeOnly?: boolean },
): SpecialtyGroup[] {
  const activeOnly = options?.activeOnly ?? false;
  const filtered = activeOnly ? specialties.filter((item) => item.active) : specialties;

  const byCategory = new Map<string, Specialty[]>();

  for (const specialty of filtered) {
    const category = specialty.category?.trim() || SPECIALTY_CATEGORY_OTHER;
    const bucket = byCategory.get(category) ?? [];
    bucket.push(specialty);
    byCategory.set(category, bucket);
  }

  const groups: SpecialtyGroup[] = [];

  for (const category of SPECIALTY_CATEGORY_ORDER) {
    const items = byCategory.get(category);
    if (items?.length) {
      groups.push({
        category,
        items: items.sort((a, b) => a.name.localeCompare(b.name, 'es')),
      });
      byCategory.delete(category);
    }
  }

  const otherItems = byCategory.get(SPECIALTY_CATEGORY_OTHER);
  if (otherItems?.length) {
    groups.push({
      category: SPECIALTY_CATEGORY_OTHER,
      items: otherItems.sort((a, b) => a.name.localeCompare(b.name, 'es')),
    });
    byCategory.delete(SPECIALTY_CATEGORY_OTHER);
  }

  for (const [category, items] of byCategory.entries()) {
    groups.push({
      category,
      items: items.sort((a, b) => a.name.localeCompare(b.name, 'es')),
    });
  }

  return groups;
}
