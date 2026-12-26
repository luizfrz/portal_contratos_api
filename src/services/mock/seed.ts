import type { AmendmentChange, Severity, Supplier, User } from '@/domain/types'

type SeedAmendment = { daysAgo: number; justification: string } & (
  | Exclude<AmendmentChange, { type: 'term' }>
  | { type: 'term'; extensionInDays: number }
)
type SeedOccurrence = { daysAgo: number; severity: Severity; description: string }

export type SeedContract = {
  sequence: string
  subject: string
  supplierId: number
  inspectorId: number
  valueInCents: number
  initialEndInDays: number
  durationInDays: number
  amendments?: SeedAmendment[]
  occurrences?: SeedOccurrence[]
  closure?: { daysAgo: number; reason: string }
}

export const MANAGER_ID = 1
const RENATA = 2
const TIAGO = 3
const EDSON = 4
const JOANA = 5

export const USERS: User[] = [
  { id: MANAGER_ID, name: 'Marcos Tavares', email: 'gestor@serraclara.test', role: 'manager' },
  { id: RENATA, name: 'Renata Queiroz', email: 'fiscal@serraclara.test', role: 'inspector' },
  { id: TIAGO, name: 'Tiago Bessa', email: 'tiago.bessa@serraclara.test', role: 'inspector' },
  { id: EDSON, name: 'Edson Lacerda', email: 'edson.lacerda@serraclara.test', role: 'inspector' },
  { id: JOANA, name: 'Joana Prado', email: 'joana.prado@serraclara.test', role: 'inspector' },
]

const PEDRA_AZUL = 1
const TRES_MARIAS = 2
const MORRO_DO_SINO = 3
const LIMPA_VALE = 4
const BOA_ESTRADA = 5
const GUARITA = 6
const ROTA_DA_SERRA = 7
const VERDE_PRACA = 8
const NEXO = 9
const FAROL = 10
const LUZ_DO_VALE = 11
const AGUA_CLARA = 12
const COLMEIA = 13
const PASSO_FIRME = 14
const HORIZONTE = 15

export const SUPPLIERS: Supplier[] = [
  { id: PEDRA_AZUL, name: 'Pedra Azul Alimentação Escolar Ltda.', cnpj: '99901042000160' },
  { id: TRES_MARIAS, name: 'Papelaria Três Marias Ltda.', cnpj: '99902275000188' },
  { id: MORRO_DO_SINO, name: 'Construtora Morro do Sino Ltda.', cnpj: '99903118000197' },
  { id: LIMPA_VALE, name: 'Limpa Vale Serviços Urbanos S.A.', cnpj: '99904366000152' },
  { id: BOA_ESTRADA, name: 'Oficina Boa Estrada Ltda.', cnpj: '99905721000108' },
  { id: GUARITA, name: 'Guarita Vigilância Patrimonial Ltda.', cnpj: '99906239000192' },
  { id: ROTA_DA_SERRA, name: 'Rota da Serra Transportes Ltda.', cnpj: '99907445000117' },
  { id: VERDE_PRACA, name: 'Verde Praça Paisagismo Ltda.', cnpj: '99908612000144' },
  { id: NEXO, name: 'Nexo Municipal Sistemas Ltda.', cnpj: '99909387000160' },
  { id: FAROL, name: 'Farol Medicamentos e Correlatos Ltda.', cnpj: '99910154000188' },
  { id: LUZ_DO_VALE, name: 'Luz do Vale Engenharia Elétrica Ltda.', cnpj: '99911893000194' },
  { id: AGUA_CLARA, name: 'Água Clara Análises Laboratoriais Ltda.', cnpj: '99912407000152' },
  { id: COLMEIA, name: 'Colmeia Eventos e Estruturas Ltda.', cnpj: '99913762000146' },
  { id: PASSO_FIRME, name: 'Passo Firme Uniformes Ltda.', cnpj: '99914538000179' },
  { id: HORIZONTE, name: 'Horizonte Telecomunicações Ltda.', cnpj: '12ABC34501DE35' },
]

export const CONTRACTS: SeedContract[] = [
  {
    sequence: '089', subject: 'Recapeamento da Avenida Coronel Amâncio', supplierId: MORRO_DO_SINO, inspectorId: TIAGO,
    valueInCents: 92_000_000, initialEndInDays: -12, durationInDays: 240,
    amendments: [
      { type: 'value', differenceInCents: 28_800_000, daysAgo: 95, justification: 'Inclusão do trecho entre a ponte e o terminal, com drenagem não prevista no projeto.' },
    ],
    occurrences: [
      { daysAgo: 30, severity: 'critical', description: 'Trecho de 80 metros entregue com espessura menor que a do projeto. Empresa notificada para refazer.' },
    ],
  },
  { sequence: '126', subject: 'Dedetização e controle de pragas em prédios públicos', supplierId: LIMPA_VALE, inspectorId: RENATA, valueInCents: 4_620_000, initialEndInDays: -5, durationInDays: 365 },
  { sequence: '058', subject: 'Locação de tendas e palco para a festa da padroeira', supplierId: COLMEIA, inspectorId: EDSON, valueInCents: 8_450_000, initialEndInDays: 0, durationInDays: 90 },
  {
    sequence: '003', subject: 'Fornecimento de gêneros alimentícios para a merenda das 23 escolas municipais', supplierId: PEDRA_AZUL, inspectorId: RENATA,
    valueInCents: 184_260_000, initialEndInDays: 9, durationInDays: 365,
    amendments: [
      { type: 'adjustment', percentage: 4.56, daysAgo: 170, justification: 'Reajuste anual previsto na cláusula nona, pela variação do índice contratado.' },
      { type: 'value', differenceInCents: 14_200_000, daysAgo: 96, justification: 'Inclusão de duas escolas que passaram a funcionar em tempo integral.' },
    ],
    occurrences: [
      { daysAgo: 41, severity: 'critical', description: 'Lote de carne recebido acima da temperatura permitida na Escola Lagoa Seca. Lote recusado e substituído no mesmo dia.' },
      { daysAgo: 6, severity: 'warning', description: 'Entrega de hortifrúti com atraso de um dia em três escolas. Fornecedor notificado por e-mail e entrega regularizada na manhã seguinte.' },
    ],
  },
  { sequence: '077', subject: 'Locação de impressoras com reposição de suprimentos para o paço municipal', supplierId: TRES_MARIAS, inspectorId: EDSON, valueInCents: 9_672_000, initialEndInDays: 16, durationInDays: 365 },
  { sequence: '040', subject: 'Manutenção corretiva e preventiva da frota de ambulâncias', supplierId: BOA_ESTRADA, inspectorId: RENATA, valueInCents: 31_840_000, initialEndInDays: 21, durationInDays: 365 },
  { sequence: '114', subject: 'Vigilância desarmada nas unidades básicas de saúde', supplierId: GUARITA, inspectorId: JOANA, valueInCents: 74_208_000, initialEndInDays: 27, durationInDays: 365 },
  { sequence: '061', subject: 'Análise da qualidade da água nos poços da zona rural', supplierId: AGUA_CLARA, inspectorId: TIAGO, valueInCents: 5_796_000, initialEndInDays: 30, durationInDays: 365 },
  { sequence: '102', subject: 'Limpeza e conservação das escolas de educação infantil', supplierId: LIMPA_VALE, inspectorId: JOANA, valueInCents: 61_250_000, initialEndInDays: 31, durationInDays: 365 },
  {
    sequence: '151', subject: 'Transporte escolar da zona rural, linhas 1 a 8', supplierId: ROTA_DA_SERRA, inspectorId: RENATA,
    valueInCents: 253_340_000, initialEndInDays: 38, durationInDays: 330,
    occurrences: [
      { daysAgo: 18, severity: 'warning', description: 'Veículo da linha 5 substituído por outro sem cinto em dois assentos. Correção feita no dia seguinte.' },
    ],
  },
  { sequence: '188', subject: 'Poda e supressão de árvores em vias públicas', supplierId: VERDE_PRACA, inspectorId: TIAGO, valueInCents: 18_730_000, initialEndInDays: 44, durationInDays: 300 },
  { sequence: '035', subject: 'Sistema de gestão da nota fiscal eletrônica de serviços', supplierId: NEXO, inspectorId: EDSON, valueInCents: 26_400_000, initialEndInDays: 52, durationInDays: 1_095 },
  { sequence: '072', subject: 'Fornecimento de medicamentos da atenção básica, lote 2', supplierId: FAROL, inspectorId: JOANA, valueInCents: 112_745_000, initialEndInDays: 58, durationInDays: 365 },
  { sequence: '093', subject: 'Uniformes escolares para o ensino fundamental', supplierId: PASSO_FIRME, inspectorId: RENATA, valueInCents: 38_915_000, initialEndInDays: 60, durationInDays: 180 },
  { sequence: '047', subject: 'Internet por fibra óptica para as unidades administrativas', supplierId: HORIZONTE, inspectorId: EDSON, valueInCents: 22_680_000, initialEndInDays: 61, durationInDays: 730 },
  { sequence: '109', subject: 'Reforma da cobertura da Escola Municipal Lagoa Seca', supplierId: MORRO_DO_SINO, inspectorId: RENATA, valueInCents: 68_990_000, initialEndInDays: 67, durationInDays: 240 },
  { sequence: '133', subject: 'Roçada e limpeza de canteiros e praças', supplierId: VERDE_PRACA, inspectorId: TIAGO, valueInCents: 42_360_000, initialEndInDays: 73, durationInDays: 365 },
  { sequence: '020', subject: 'Exames laboratoriais para a rede municipal de saúde', supplierId: AGUA_CLARA, inspectorId: JOANA, valueInCents: 19_840_000, initialEndInDays: 81, durationInDays: 365 },
  { sequence: '165', subject: 'Manutenção da iluminação pública, região norte', supplierId: LUZ_DO_VALE, inspectorId: TIAGO, valueInCents: 87_120_000, initialEndInDays: 88, durationInDays: 365 },
  { sequence: '084', subject: 'Material de expediente para as secretarias', supplierId: TRES_MARIAS, inspectorId: EDSON, valueInCents: 13_275_000, initialEndInDays: 90, durationInDays: 365 },
  { sequence: '119', subject: 'Coleta e destinação de resíduos dos serviços de saúde', supplierId: LIMPA_VALE, inspectorId: JOANA, valueInCents: 29_460_000, initialEndInDays: 91, durationInDays: 365 },
  { sequence: '145', subject: 'Aquisição de mobiliário para creches', supplierId: TRES_MARIAS, inspectorId: RENATA, valueInCents: 21_876_000, initialEndInDays: 131, durationInDays: 240 },
  {
    sequence: '012', subject: 'Coleta e transporte de resíduos sólidos domiciliares', supplierId: LIMPA_VALE, inspectorId: TIAGO,
    valueInCents: 648_000_000, initialEndInDays: -60, durationInDays: 365,
    amendments: [
      { type: 'term', extensionInDays: 365, daysAgo: 75, justification: 'Serviço contínuo, com preço vantajoso confirmado em pesquisa de mercado.' },
      { type: 'adjustment', percentage: 5.12, daysAgo: 58, justification: 'Reajuste anual previsto em contrato, aplicado na prorrogação.' },
    ],
  },
  {
    sequence: '028', subject: 'Construção da Unidade Básica de Saúde do bairro Boa Vista', supplierId: MORRO_DO_SINO, inspectorId: JOANA,
    valueInCents: 214_500_000, initialEndInDays: 110, durationInDays: 420,
    amendments: [
      { type: 'term', extensionInDays: 90, daysAgo: 40, justification: 'Chuvas acima da média paralisaram a fundação por doze semanas.' },
    ],
  },
  { sequence: '171', subject: 'Modernização da iluminação da praça central com lâmpadas de LED', supplierId: LUZ_DO_VALE, inspectorId: EDSON, valueInCents: 35_780_000, initialEndInDays: 156, durationInDays: 210 },
  { sequence: '096', subject: 'Transporte de pacientes para tratamento fora do município', supplierId: ROTA_DA_SERRA, inspectorId: JOANA, valueInCents: 97_300_000, initialEndInDays: 178, durationInDays: 365 },
  { sequence: '052', subject: 'Fornecimento de medicamentos de uso contínuo, lote 1', supplierId: FAROL, inspectorId: JOANA, valueInCents: 143_990_000, initialEndInDays: 203, durationInDays: 365 },
  { sequence: '138', subject: 'Vigilância eletrônica do almoxarifado central', supplierId: GUARITA, inspectorId: EDSON, valueInCents: 15_840_000, initialEndInDays: 240, durationInDays: 365 },
  { sequence: '182', subject: 'Manutenção de tratores e máquinas agrícolas', supplierId: BOA_ESTRADA, inspectorId: TIAGO, valueInCents: 27_450_000, initialEndInDays: 287, durationInDays: 365 },
  { sequence: '190', subject: 'Sistema de prontuário eletrônico para as unidades de saúde', supplierId: NEXO, inspectorId: EDSON, valueInCents: 53_600_000, initialEndInDays: 640, durationInDays: 730 },
  { sequence: '007', subject: 'Reforma do ginásio poliesportivo Dona Alzira', supplierId: MORRO_DO_SINO, inspectorId: TIAGO, valueInCents: 73_215_000, initialEndInDays: -70, durationInDays: 300, closure: { daysAgo: 58, reason: 'Obra concluída e recebida em definitivo.' } },
  { sequence: '066', subject: 'Aquisição de cestas de alimentos para a assistência social', supplierId: PEDRA_AZUL, inspectorId: RENATA, valueInCents: 39_850_000, initialEndInDays: -130, durationInDays: 180, closure: { daysAgo: 126, reason: 'Todas as entregas foram feitas e conferidas.' } },
  { sequence: '081', subject: 'Estrutura para a feira do livro municipal', supplierId: COLMEIA, inspectorId: EDSON, valueInCents: 11_260_000, initialEndInDays: -200, durationInDays: 60, closure: { daysAgo: 198, reason: 'Evento realizado e estrutura desmontada.' } },
  { sequence: '155', subject: 'Uniformes para as equipes de limpeza urbana', supplierId: PASSO_FIRME, inspectorId: TIAGO, valueInCents: 6_935_000, initialEndInDays: 45, durationInDays: 180, closure: { daysAgo: 20, reason: 'Rescisão amigável, com o saldo não entregue cancelado.' } },
]
