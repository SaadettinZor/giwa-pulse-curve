# GIWA Pulse Curve

Token oluşturma ve alım satım için test uygulaması. Buradaki ETH ve tokenların parasal değeri yoktur.

## Sözlük
- **Cüzdan:** İşlemleri onayladığınız tarayıcı eklentisi (ör. MetaMask).
- **Gas:** Ağa ödenen işlem ücreti.
- **WETH:** ETH’nin token hâli. Curve’de alış WETH ile yapılır.
- **Bonding curve:** Token alındıkça fiyatı yükselten, satıldıkça düşüren kontrat.
- **Config:** Zincire kaydedilmiş kurallar (ücret, arz, mezuniyet hedefi).
- **Mezuniyet:** Hedef WETH toplanınca likiditenin havuza taşınması.

## Kurulum
1. nodejs.org adresinden Node.js 24 kurun.
2. MetaMask kurun. Test için yeni, boş bir cüzdan kullanın. Gizli kelimelerinizi kimseye ve hiçbir siteye yazmayın.
3. Zip dosyasını açın, klasörün içinde bir terminal açın.
4. `npm ci` yazın (SDK 0.4.4 sabitlenmiş olarak kurulur).
5. `npm run dev` yazın, terminalde çıkan adresi (genelde http://localhost:5173) tarayıcıda açın.

## Test adımları
1. https://faucet.giwa.io adresinden test ETH alın.
2. **Cüzdanı bağla**’ya basın ve GIWA Sepolia’ya geçişi onaylayın.
3. **Config listesini getir**’e basın ve bir Config seçin. Ücreti, operatör payını, Partner cüzdanını ve mezuniyet hedefini okuyun.
4. İnceleyip onayladığınız numarayı `src/config.ts` içine yazın, örneğin `[12n]` (12 yalnızca örnektir). Dosyayı kaydedin, sayfa yenilenince cüzdanı tekrar bağlayıp listeyi getirin ve aynı Config’i seçin.
5. Ad, sembol ve metadata URI yazıp **Önizle**’ye basın. Planı okuyun, sonra **Onayla**’ya basın. Token ve curve adreslerini saklayın.
6. Miktara `0.001` yazın, **ETH’yi WETH’e çevir**, sonra onaylayın. Gas için cüzdanda ETH bırakın.
7. **Alışı önizle**. İlk seferde harcama izni çıkar; onaylayın, tekrar **Alışı önizle** deyin ve alışı onaylayın.
8. Satış için miktara token sayısını yazıp **Satışı önizle** deyin (yine önce izin, sonra satış).
9. **Durumu göster** ile ilerlemeye bakın. “Mezuniyete hazır” yazınca **Havuza taşımayı önizle** deyip onaylayın.

## Ücret neden %1,5 olmayabilir?
Toplam işlem ücretinin %20’si protokole gider. Kalan, Creator (token sahibi) ve Partner (operatör) arasında Config’e göre bölünür.
Operatörün net %1,5 alması için toplam ücret en az %1,875 olmalıdır (Creator payı sıfırken).
Toplam %1,5 ücretli bir Config’de operatör en fazla %1,2 alır.
Ücret, Config’deki Partner cüzdanına gider. Bu cüzdan sizin değilse gelir de sizin olmaz.
Kendi Config’inizi kaydetmek bu uygulamada yok; https://docs.ammora.org/guides/launchpad sayfasının 2. bölümünü izleyin.

## Dikkat
- Config’i onaylamadan önce mezuniyet rezervlerini https://docs.ammora.org/ai/launchpad-graduation-safety.md ile kontrol edin. “Açık” olması güvenli olduğunu göstermez.
- Hedefe çok yakın bir alış, sonraki alıcıya işlem yapılamayacak kadar küçük bir pay bırakabilir (“terminal dust”). Uygulama bunu önceden tespit etmez.
- Mezuniyetten sonraki havuzda alım satım ve ücret talebi bu uygulamada yoktur.
