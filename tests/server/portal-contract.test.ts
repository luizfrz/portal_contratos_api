import { describePortalService } from '../service/portal-contract.ts'
import { createTestApis, visit } from './api.ts'

const apis = createTestApis()

describePortalService(async () => visit(await apis.start()).portal)
