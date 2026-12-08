const fs=require("fs"),assert=require("assert");
const read=p=>fs.readFileSync(p,"utf8");
const safety=read("lib/safety-plan.ts"),page=read("app/saude/plano-seguranca/page.tsx"),contacts=read("components/saude/TrustedContactsM114.tsx");
assert(safety.includes("trustedContacts: TrustedContact[]")&&safety.includes("normalizeTrustedContact"));
assert(page.includes("TrustedContactsM114")&&contacts.includes("O VAULT nunca liga nem envia mensagens sozinho"));
assert(contacts.includes("tel:${contact.phone}")&&contacts.includes("sms:${contact.phone}"));
const domain=read("lib/health-reminders/domain.ts"),scheduler=read("lib/health-reminders/scheduler.ts");
assert(domain.includes('health_record:humor')&&domain.includes("sem interpretar ausência"));
assert(scheduler.includes('privateCheckIn')&&scheduler.includes('Lembrete do Vault')&&scheduler.includes('atividade que você configurou'));
const home=read("components/home/HomeCommandCenter.tsx");
// M118: a chave e o evento são constantes locais do NOVO botão. O teste
// verifica a função e seu consumidor, não a grafia do literal no setItem().
const toggle=read('components/home/HomeEssentialToggleM118.tsx');
const center=read('components/home/HomeCommandCenter.tsx');
const pageHome=read('app/page.tsx');
const prefs=read('lib/preferences/experience.ts'),provider=read('components/ExperiencePreferencesProvider.tsx');
assert(prefs.includes('vault:home:essential:v1')&&prefs.includes('readLegacyExperience'),'M114B/M118: chave antiga preservada como fallback sem upload presumido');
assert(toggle.includes('useExperiencePreferences()')&&toggle.includes('change("home_mode"')&&toggle.includes('onClick={()=>toggle(mode)}')&&toggle.includes('aria-pressed={essential===mode}')&&toggle.includes('([true,false] as const).map'),'M114B/M118: controle funcional e acessível');
assert(center.includes('useExperiencePreferences()')&&center.includes('values.home_mode==="essential"&&!temporaryHomeComplete'),'M114B/M118: Central lê a mesma autoridade');
assert(provider.includes('settingsRepository.setExperiencePreference')&&provider.includes('db.settings.where("user_id").equals(userId)'),'M114B/M118: persistência e isolamento no repositório');
assert(toggle.includes('addEventListener("vault:home:request-complete",revealHome)')&&toggle.includes('removeEventListener("vault:home:request-complete",revealHome)'),'M114B/M118: acesso contextual sem sobrescrever preferência');
assert((center.match(/!essential\s*\?\s*\(\s*<ClinicalDisclosure/g)||[]).length===2,
  'M114B/M118: duas áreas secundárias reagem ao modo Essencial');
assert(center.includes('id="home-outras-areas"')&&center.includes('id="home-organizacao"'),
  'M114B/M118: áreas do modo completo preservadas');
assert(!center.includes('onClick={toggleEssential}') && !center.includes('>Modo Essencial</strong>'),
  'M114B/M118: sem duplicidade do controle dentro da Central');
assert(pageHome.includes('<HomeEssentialToggleM118 />')&&toggle.includes('aria-label="Visualização da Home"')&&toggle.includes('mode?"Essencial":"Completo"'),
  'M114B/M118: controle visível da Home e acessível');

console.log("VAULT M114 B: contatos explícitos, check-in privado e mesma Home em modo essencial OK.");
