import {PlusCircle,FlaskConical,Building2,MapPin,type LucideIcon} from 'lucide-react';
export type LocalTypeStyle={label:string;shortLabel:string;color:string;icon:LucideIcon};
export const LOCAL_TYPE_STYLE:Record<string,LocalTypeStyle>={
 posto_saude:{label:'Posto de Saúde / UBS',shortLabel:'Posto / UBS',color:'#34D399',icon:PlusCircle},
 laboratorio:{label:'Laboratório',shortLabel:'Laboratório',color:'#A78BFA',icon:FlaskConical},
 clinica:{label:'Clínica',shortLabel:'Clínica',color:'#38BDF8',icon:Building2},
 outro:{label:'Outro Local de Saúde',shortLabel:'Outro',color:'#F59E0B',icon:MapPin}
};
