import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GerenciadorAmbiente } from './GerenciadorAmbiente.js';

const configAtiva = GerenciadorAmbiente.obterConfiguracaoAtiva();

export const AMBIENTE_ATUAL = configAtiva.ambiente;
export const EH_HOMOLOGACAO = configAtiva.ehHomologacao;
export const URL_SUPABASE = configAtiva.url;
export const CHAVE_ANON_SUPABASE = configAtiva.chave;

const opcoesCliente = configAtiva.storageKey
    ? { auth: { storageKey: configAtiva.storageKey } }
    : undefined;

export const clienteSupabase = createClient(URL_SUPABASE, CHAVE_ANON_SUPABASE, opcoesCliente);
