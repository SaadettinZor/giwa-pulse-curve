import {
  AMMORA_PROTOCOL_TRADING_FEE_SHARE_BPS as PROTOCOL, AmmoraV4LaunchCurveClient,
  ammoraLaunchConfigRegistryV4Abi, buildCreateAmmoraV4Launch, getAmmoraV4ConfigAtBlock,
  giwaSepoliaAutoRouteDeployment as dep, parseAmmoraV4LaunchCreatedReceipt,
} from '@ammora-protocol/sdk';
import { createPublicClient, createWalletClient, custom, defineChain, encodeFunctionData, erc20Abi,
  formatEther, formatUnits, http, parseAbi, parseUnits, type Address, type Hex, type TransactionReceipt } from 'viem';
import { APPROVED_CONFIG_IDS, PREFERRED_OWNER_FEE_PERCENT as PREF } from './config';

const chain = defineChain({ id: 91342, name: 'GIWA Sepolia', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://sepolia-rpc.giwa.io'] } },
  contracts: { multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' } } });
const client = createPublicClient({ chain, transport: http() });
const core = dep.contracts.launch;
const WETH: Address = '0x4200000000000000000000000000000000000006';
const registry = { address: core.configRegistry as Address, abi: ammoraLaunchConfigRegistryV4Abi } as const;
const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const val = (id: string) => $(id).value.trim();
const log = (m: string) => { $('log').textContent = m; };
const eth = (window as any).ethereum;
let account: Address | undefined;
let pending: (() => Promise<void>) | undefined;
const clear = () => { pending = undefined; $('preview').hidden = true; };
const me = () => { if (!account) throw new Error('Önce cüzdanı bağlayın.'); return account; };
const on = (id: string, fn: () => Promise<void>) => { $(id).onclick = async () => {
  if (id !== 'confirm') clear();
  try { await fn(); } catch (e: any) { log('Hata: ' + (e.shortMessage ?? e.message)); }
}; };

async function preview(title: string, lines: string[], tx: { to: Address; data?: Hex; value?: bigint },
  done?: (r: TransactionReceipt) => void) {
  const from = me(), value = tx.value ?? 0n;
  // estimateGas işlemi simüle eder; revert olacaksa imza istenmeden burada durur.
  const [gas, fees] = await Promise.all([client.estimateGas({ account: from, ...tx }), client.estimateFeesPerGas()]);
  const expires = Date.now() + 120_000;
  $('plan').textContent = [title, ...lines, `Gönderen: ${from}`, `Hedef: ${tx.to}`, `Gönderilen ETH: ${formatEther(value)}`,
    `Tahmini en yüksek L2 gas ücreti: ${formatEther(gas * fees.maxFeePerGas)} ETH (L1 veri ücreti hariç)`,
    `Veri: ${tx.data ?? '0x'}`].join('\n');
  $('preview').hidden = false;
  pending = async () => {
    if (Date.now() > expires) throw new Error('Önizleme eskidi, yeniden önizleyin.');
    if (Number(await eth.request({ method: 'eth_chainId' })) !== chain.id) throw new Error('Cüzdan ağı GIWA Sepolia değil.');
    const wallet = createWalletClient({ account: from, chain, transport: custom(eth) });
    const hash = await wallet.sendTransaction({ ...tx, gas: gas * 12n / 10n });
    log('Gönderildi, onay bekleniyor: ' + hash);
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success') throw new Error('İşlem başarısız: ' + hash);
    log('Onaylandı: ' + hash);
    done?.(receipt);
  };
}
on('confirm', async () => { const run = pending; clear(); await run?.(); });
on('cancel', async () => log('İşlem iptal edildi.'));

on('connect', async () => {
  if (!eth) throw new Error('Tarayıcı cüzdanı bulunamadı (ör. MetaMask).');
  [account] = await eth.request({ method: 'eth_requestAccounts' });
  try { await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x164ce' }] }); }
  catch (e: any) {
    if (e.code !== 4902) throw e;
    await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: '0x164ce', chainName: chain.name,
      nativeCurrency: chain.nativeCurrency, rpcUrls: chain.rpcUrls.default.http, blockExplorerUrls: ['https://sepolia-explorer.giwa.io'] }] });
  }
  $('who').textContent = account!;
});
eth?.on?.('accountsChanged', (a: Address[]) => { account = a[0]; $('who').textContent = a[0] ?? ''; clear(); });
eth?.on?.('chainChanged', clear);

const pct = (bps: number) => (bps / 100).toFixed(2) + '%';
const ownerBps = (c: any) => Number(c.cliffFeeBps) * (10000 - PROTOCOL) / 10000 * (10000 - Number(c.creatorShareOfNonProtocolBps)) / 10000;
const readConfig = async (id: bigint) => getAmmoraV4ConfigAtBlock(client, registry.address, id, await client.getBlockNumber());

async function showConfig() {
  const id = BigInt(val('configs') || 0); if (!id) return;
  const { config: c, enabled } = await readConfig(id);
  $('configInfo').textContent = [
    `Config #${id} (${enabled ? 'açık' : 'kapalı'}, ${APPROVED_CONFIG_IDS.includes(id) ? 'onaylı' : 'ONAYSIZ'})`,
    `Başlangıç işlem ücreti: ${pct(Number(c.cliffFeeBps))}`,
    `Operatör (Partner) payı: ${pct(ownerBps(c))}; tercih: ${PREF}%`,
    `Partner cüzdanı: ${c.partnerRecipient}${c.partnerRecipient.toLowerCase() === account?.toLowerCase() ? ' (siz)' : ' (SİZ DEĞİL)'}`,
    `Oluşturma ücreti: ${formatEther(c.poolCreationFee)} ETH`,
    `Mezuniyet hedefi: ${formatEther(c.migrationQuoteThreshold)} WETH`].join('\n');
}
$('configs').onchange = () => { clear(); showConfig().catch(e => log(e.message)); };

on('load', async () => {
  log('Okunuyor…');
  const next = await client.readContract({ ...registry, functionName: 'nextConfigId' }) as bigint;
  const ids = Array.from({ length: Number(next) - 1 }, (_, i) => BigInt(i + 1));
  const res = await client.multicall({ contracts: ids.flatMap(id => [
    { ...registry, functionName: 'get', args: [id] }, { ...registry, functionName: 'enabled', args: [id] }]) as any }) as any[];
  const rows = ids.map((id, i) => ({ id, c: res[2 * i].result, open: res[2 * i + 1].result }))
    .filter(r => r.open && r.c?.quoteToken.toLowerCase() === WETH.toLowerCase())
    .sort((a, b) => Math.abs(ownerBps(a.c) - PREF * 100) - Math.abs(ownerBps(b.c) - PREF * 100));
  $('configs').replaceChildren(...rows.map(r => new Option(
    `#${r.id}: ücret ${pct(Number(r.c.cliffFeeBps))}, operatör ${pct(ownerBps(r.c))}${APPROVED_CONFIG_IDS.includes(r.id) ? ' ✔ onaylı' : ''}`, String(r.id))));
  log(rows.some(r => Math.abs(ownerBps(r.c) - PREF * 100) < 0.01) ? 'Tercih edilen payı veren Config var.'
    : `Operatöre ${PREF}% veren açık Config yok. Listedeki desteklenen ayarlardan birini seçin.`);
  await showConfig();
});

on('create', async () => {
  const id = BigInt(val('configs') || 0);
  if (!APPROVED_CONFIG_IDS.includes(id)) throw new Error('Bu Config onaylı değil. src/config.ts içine ekleyin.');
  const { config: c, enabled } = await readConfig(id);
  if (!enabled) throw new Error('Config kapalı.');
  const tx = buildCreateAmmoraV4Launch({ name: val('name'), symbol: val('symbol'), metadataURI: val('uri'),
    creatorMetadataURI: '', tokenDecimals: c.tokenDecimals }, id, c.poolCreationFee) as { data: Hex; value?: bigint };
  await preview('TOKEN OLUŞTURMA', [`Config #${id}, işlem ücreti ${pct(Number(c.cliffFeeBps))}`, `${val('name')} (${val('symbol')})`],
    { to: core.factory as Address, data: tx.data, value: c.poolCreationFee },
    r => { const l = parseAmmoraV4LaunchCreatedReceipt(r, core.factory as Address); $('curve').value = l.curve;
      log(`Token: ${l.token}\nCurve: ${l.curve}\nBu iki adresi saklayın.`); });
});

const curveClient = () => new AmmoraV4LaunchCurveClient(client, val('curve') as Address,
  { launchFactory: core.factory as Address, feePolicy: core.feePolicy as Address });

async function trade(sell: boolean) {
  const from = me(), cc = curveClient(), state = await cc.getState();
  if (state.status !== 1) throw new Error('Curve alım satıma açık değil. Mezuniyet durumuna bakın.');
  const decimals = (t: Address) => client.readContract({ address: t, abi: erc20Abi, functionName: 'decimals' });
  const [baseD, quoteD] = await Promise.all([decimals(state.baseToken), decimals(state.quoteToken)]);
  const inD = sell ? baseD : quoteD, outD = sell ? quoteD : baseD;
  const amount = parseUnits(val('amount'), inD);
  const quote = await cc.quoteExactInput(amount, sell);
  if (amount <= 0n || quote.amountOut === 0n) throw new Error('Bu miktar için çıktı yok.');
  const token = sell ? state.baseToken : state.quoteToken;
  const read = { address: token, abi: erc20Abi } as const;
  const [balance, allowance] = await Promise.all([
    client.readContract({ ...read, functionName: 'balanceOf', args: [from] }),
    client.readContract({ ...read, functionName: 'allowance', args: [from, cc.curve] })]);
  if (balance < amount) throw new Error(sell ? 'Token bakiyesi yetersiz.' : 'WETH yetersiz. Önce ETH’yi WETH’e çevirin.');
  // collectFeeMode 0: ücret WETH; 1: ücret alınan varlık.
  const { config } = await readConfig(state.configId);
  const feeD = Number(config.collectFeeMode) === 0 ? quoteD : outD;
  const lines = [`Verilen: ${val('amount')} ${sell ? 'token' : 'WETH'}`,
    `Beklenen: ${formatUnits(quote.amountOut, outD)} ${sell ? 'WETH' : 'token'}`,
    `İşlem ücreti: ${formatUnits(quote.fee, feeD)} (güncel oran ${pct(state.currentFeeBps)})`,
    `Kullanılmayacak miktar: ${formatUnits(quote.amountLeft, inD)}`];
  if (allowance < amount) return preview('ADIM 1/2: HARCAMA İZNİ (sonra tekrar önizleyin)', lines,
    { to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [cc.curve, amount] }) });
  const plan = await cc.planSwapExactInput({ includedAmountIn: amount, baseForQuote: sell, allowPartialFill: quote.amountLeft > 0n,
    slippageBps: 100, recipient: from, deadline: BigInt(Math.floor(Date.now() / 1000) + 300) });
  await preview(sell ? 'SATIŞ' : 'ALIŞ', [...lines, `En az alacağınız (%1 kayma): ${formatUnits(plan.quote.minimumAmountOut, outD)}`], plan.transaction);
}
on('buy', () => trade(false));
on('sell', () => trade(true));
on('wrap', () => preview('ETH → WETH (1:1)', [`Miktar: ${val('amount')} ETH`], { to: WETH,
  data: encodeFunctionData({ abi: parseAbi(['function deposit() payable']), functionName: 'deposit' }), value: parseUnits(val('amount'), 18) }));

on('status', async () => {
  const s = await curveClient().getState();
  const percent = s.status === 3 ? 100 : Number(s.quoteReserve * 10000n / (s.migrationQuoteThreshold || 1n)) / 100;
  $<HTMLProgressElement>('bar').value = Math.min(percent, 100);
  $('grad').textContent = [['Henüz aktif değil', 'Curve’de işlem açık', 'Mezuniyete hazır: havuza taşınmalı', 'Mezun oldu: havuzda'][s.status] ?? `Durum ${s.status}`,
    `İlerleme: %${percent.toFixed(2)}`, `Toplanan: ${formatEther(s.quoteReserve)} / ${formatEther(s.migrationQuoteThreshold)} WETH`].join('\n');
});
on('migrate', async () => {
  const plan = await curveClient().planMigrateAtBlock(await client.getBlockNumber());
  await preview('MEZUNİYET: LİKİDİTEYİ HAVUZA TAŞI', ['İşlem ücreti yok; yalnızca gas.'], plan.transaction);
});
