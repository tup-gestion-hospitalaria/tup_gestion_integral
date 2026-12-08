/** Orden de categorías para selectores y documentación. */
export const SPECIALTY_CATEGORY_ORDER = [
  'Clínicas Básicas y Medicina Interna',
  'Especialidades Clínicas',
  'Especialidades Quirúrgicas',
  'Especialidades Gineco-Obstétricas',
  'Especialidades Pediátricas',
  'Servicios Centrales y Apoyo'
];

/**
 * Catálogo sugerido (Res. Ministerial N° 1814/2015 y COFESA).
 * Precarga idempotente por institución; editable después vía API.
 */
export const DEFAULT_SPECIALTIES = [
  { name: 'Clínica Médica', category: 'Clínicas Básicas y Medicina Interna' },
  {
    name: 'Medicina General y/o Medicina de Familia',
    category: 'Clínicas Básicas y Medicina Interna'
  },
  { name: 'Pediatría', category: 'Clínicas Básicas y Medicina Interna' },
  { name: 'Geriatría', category: 'Clínicas Básicas y Medicina Interna' },

  { name: 'Alergia e Inmunología', category: 'Especialidades Clínicas' },
  { name: 'Cardiología', category: 'Especialidades Clínicas' },
  { name: 'Dermatología', category: 'Especialidades Clínicas' },
  { name: 'Endocrinología', category: 'Especialidades Clínicas' },
  { name: 'Gastroenterología', category: 'Especialidades Clínicas' },
  { name: 'Hematología', category: 'Especialidades Clínicas' },
  { name: 'Infectología', category: 'Especialidades Clínicas' },
  { name: 'Nefrología', category: 'Especialidades Clínicas' },
  { name: 'Neumonología', category: 'Especialidades Clínicas' },
  { name: 'Neurología', category: 'Especialidades Clínicas' },
  { name: 'Oncología', category: 'Especialidades Clínicas' },
  { name: 'Reumatología', category: 'Especialidades Clínicas' },
  { name: 'Nutrición', category: 'Especialidades Clínicas' },
  { name: 'Medicina del Deporte', category: 'Especialidades Clínicas' },
  { name: 'Medicina del Trabajo', category: 'Especialidades Clínicas' },
  { name: 'Medicina Legal', category: 'Especialidades Clínicas' },
  { name: 'Medicina Paliativa', category: 'Especialidades Clínicas' },

  { name: 'Cirugía General', category: 'Especialidades Quirúrgicas' },
  { name: 'Cirugía Cardiovascular', category: 'Especialidades Quirúrgicas' },
  { name: 'Cirugía de Cabeza y Cuello', category: 'Especialidades Quirúrgicas' },
  { name: 'Cirugía de Tórax (Torácica)', category: 'Especialidades Quirúrgicas' },
  { name: 'Cirugía Infantil (Pediátrica)', category: 'Especialidades Quirúrgicas' },
  { name: 'Cirugía Plástica y Reparadora', category: 'Especialidades Quirúrgicas' },
  { name: 'Cirugía Vascular Periférica', category: 'Especialidades Quirúrgicas' },
  { name: 'Coloproctología', category: 'Especialidades Quirúrgicas' },
  { name: 'Neurocirugía', category: 'Especialidades Quirúrgicas' },
  { name: 'Ortopedia y Traumatología', category: 'Especialidades Quirúrgicas' },
  { name: 'Oftalmología', category: 'Especialidades Quirúrgicas' },
  { name: 'Otorrinolaringología', category: 'Especialidades Quirúrgicas' },
  { name: 'Urología', category: 'Especialidades Quirúrgicas' },
  { name: 'Mastología', category: 'Especialidades Quirúrgicas' },

  { name: 'Ginecología', category: 'Especialidades Gineco-Obstétricas' },
  { name: 'Obstetricia', category: 'Especialidades Gineco-Obstétricas' },
  { name: 'Tocoginecología', category: 'Especialidades Gineco-Obstétricas' },

  { name: 'Cardiología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Endocrinología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Gastroenterología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Infectología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Nefrología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Neonatología', category: 'Especialidades Pediátricas' },
  { name: 'Neumonología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Neurología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Reumatología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Terapia Intensiva Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Ortopedia y Traumatología Infantil', category: 'Especialidades Pediátricas' },
  { name: 'Dermatología Pediátrica', category: 'Especialidades Pediátricas' },
  { name: 'Alergia e Inmunología Pediátrica', category: 'Especialidades Pediátricas' },
  { name: 'Cirugía Cardiovascular Pediátrica', category: 'Especialidades Pediátricas' },
  { name: 'Hemato-Oncología Pediátrica', category: 'Especialidades Pediátricas' },

  { name: 'Anatomía Patológica', category: 'Servicios Centrales y Apoyo' },
  { name: 'Anestesiología', category: 'Servicios Centrales y Apoyo' },
  { name: 'Diagnóstico por Imágenes', category: 'Servicios Centrales y Apoyo' },
  { name: 'Hemoterapia e Inmunohematología', category: 'Servicios Centrales y Apoyo' },
  { name: 'Medicina Nuclear', category: 'Servicios Centrales y Apoyo' },
  { name: 'Radioterapia o Terapia Radiante', category: 'Servicios Centrales y Apoyo' },
  { name: 'Terapia Intensiva', category: 'Servicios Centrales y Apoyo' },
  { name: 'Emergentología', category: 'Servicios Centrales y Apoyo' },
  { name: 'Psiquiatría', category: 'Servicios Centrales y Apoyo' },
  { name: 'Psiquiatría Infanto Juvenil', category: 'Servicios Centrales y Apoyo' },
  { name: 'Genética Médica', category: 'Servicios Centrales y Apoyo' },
  { name: 'Farmacología Clínica', category: 'Servicios Centrales y Apoyo' },
  { name: 'Toxicología', category: 'Servicios Centrales y Apoyo' },
  { name: 'Electrofisiología Cardíaca', category: 'Servicios Centrales y Apoyo' },
  { name: 'Hepatología', category: 'Servicios Centrales y Apoyo' },
  { name: 'Salud Pública', category: 'Servicios Centrales y Apoyo' },
  { name: 'Quemados', category: 'Servicios Centrales y Apoyo' }
];