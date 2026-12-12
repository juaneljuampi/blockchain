
import { useState, useEffect } from "react";
import {
  BrowserProvider,
  Contract,
  keccak256,
  isAddress,
  getAddress,
} from "ethers";
import {
  GraduationCap,
  Wallet,
  ShieldCheck,
  FilePlus,
  FileSearch,
  FileX,
  Network,
  History,
} from "lucide-react";

import artifact from "./contracts/AcademicCertificates.json";
import "./App.css";

const ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS;
const CHAIN_ID = 31337n;

type EthereumProvider = ConstructorParameters<typeof BrowserProvider>[0] & {
  on?: (event: string, callback: () => void) => void;
  removeListener?: (event: string, callback: () => void) => void;
};

type Certificate = {
  id: string;
  name: string;
  hash: string;
  active: boolean;
};

type Transaction = {
  action: string;
  hash: string;
  block: number;
};

function App() {
  const [account, setAccount] = useState("");
  const [owner, setOwner] = useState("");
  const [student, setStudent] = useState("");
  const [folio, setFolio] = useState("");
  const [name, setName] = useState("");
  const [documentHash, setDocumentHash] = useState("");
  const [searchWallet, setSearchWallet] = useState("");
  const [verificationHash, setVerificationHash] = useState("");
  const [revokeWallet, setRevokeWallet] = useState("");
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const isAdmin =
    account !== "" &&
    account.toLowerCase() === owner.toLowerCase();

  function ethereum() {
    const eth = (
      window as Window & { ethereum?: EthereumProvider }
    ).ethereum;

    if (!eth) {
      throw new Error("Debes instalar MetaMask.");
    }

    return eth;
  }

  function notify(text: string, failed = false) {
    setMessage(text);
    setError(failed);
  }

  function showError(err: unknown) {
    const e = err as {
      shortMessage?: string;
      reason?: string;
      message?: string;
    };

    notify(
      e.reason || e.shortMessage || e.message || "Error inesperado",
      true
    );
  }

  async function getContract(write = false) {
    const provider = new BrowserProvider(ethereum());
    const network = await provider.getNetwork();

    if (network.chainId !== CHAIN_ID) {
      throw new Error("Selecciona la red Hardhat Local (31337).");
    }

    if (!ADDRESS || !isAddress(ADDRESS)) {
      throw new Error("Direccion del contrato invalida.");
    }

    if ((await provider.getCode(ADDRESS)) === "0x") {
      throw new Error("El contrato no esta desplegado en esta red.");
    }

    return new Contract(
      ADDRESS,
      artifact.abi,
      write ? await provider.getSigner() : provider
    );
  }

  async function connectWallet() {
    setBusy(true);

    try {
      const provider = new BrowserProvider(ethereum());

      const accounts = await provider.send(
        "eth_requestAccounts",
        []
      );

      try {
        await provider.send("wallet_switchEthereumChain", [
          { chainId: "0x7a69" },
        ]);
      } catch {
        throw new Error(
          "Selecciona Hardhat Local en MetaMask y vuelve a conectar."
        );
      }

      const contract = await getContract();
      const contractOwner = await contract.owner();

      setAccount(getAddress(accounts[0]));
      setOwner(contractOwner);

      notify("Wallet conectada correctamente.");
    } catch (err) {
      setAccount("");
      setOwner("");
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const eth = (
      window as Window & { ethereum?: EthereumProvider }
    ).ethereum;

    const reset = () => {
      setAccount("");
      setOwner("");
      setCertificate(null);
      setMessage("Wallet o red modificada. Vuelve a conectar.");
      setError(false);
    };

    eth?.on?.("accountsChanged", reset);
    eth?.on?.("chainChanged", reset);

    return () => {
      eth?.removeListener?.("accountsChanged", reset);
      eth?.removeListener?.("chainChanged", reset);
    };
  }, []);

  async function hashFile(
    file: File | undefined,
    setter: (hash: string) => void
  ) {
    setter("");

    if (!file) return;

    try {
      if (!file.name.toLowerCase().endsWith(".pdf")) {
        throw new Error("Selecciona un documento PDF.");
      }

      const buffer = await file.arrayBuffer();
      const hash = keccak256(new Uint8Array(buffer));

      setter(hash);
      notify("Hash Keccak-256 generado correctamente.");
    } catch (err) {
      showError(err);
    }
  }

  async function issueCertificate() {
    setBusy(true);

    try {
      if (!isAdmin) {
        throw new Error("Solo el administrador puede emitir.");
      }

      if (!isAddress(student)) {
        throw new Error("Wallet del estudiante invalida.");
      }

      if (!/^[1-9]\d*$/.test(folio)) {
        throw new Error("Ingresa un folio mayor que cero.");
      }

      if (!name.trim() || !documentHash) {
        throw new Error("Completa el nombre y selecciona un PDF.");
      }

      const contract = await getContract(true);

      const tx = await contract.emitirCertificado(
        student,
        BigInt(folio),
        name.trim(),
        documentHash
      );

      notify("Esperando confirmacion de la blockchain...");

      const receipt = await tx.wait();

      setTransactions((previous) => [
        {
          action: "Emision",
          hash: tx.hash,
          block: receipt.blockNumber,
        },
        ...previous,
      ]);

      notify("Certificado emitido exitosamente.");
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  async function verifyCertificate(checkIntegrity: boolean) {
    setBusy(true);
    setCertificate(null);

    try {
      if (!isAddress(searchWallet)) {
        throw new Error("Ingresa una wallet valida.");
      }

      const contract = await getContract();

      const result = await contract.consultarHistorial(
        searchWallet
      );

      setCertificate({
        id: result[0].toString(),
        name: result[1],
        hash: result[2],
        active: result[3],
      });

      if (!result[3]) {
        notify("El certificado se encuentra revocado.", true);
        return;
      }

      if (checkIntegrity) {
        if (!verificationHash) {
          throw new Error("Selecciona el PDF que deseas verificar.");
        }

        const valid = await contract.verificarIntegridad(
          searchWallet,
          verificationHash
        );

        notify(
          valid
            ? "Documento autentico: el hash coincide."
            : "Documento no autentico: el hash no coincide.",
          !valid
        );
      } else {
        notify("Certificado encontrado y vigente.");
      }
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  async function revokeCertificate() {
    if (!isAdmin) {
      notify("Solo el administrador puede revocar.", true);
      return;
    }

    if (!isAddress(revokeWallet)) {
      notify("Ingresa una wallet valida.", true);
      return;
    }

    if (!window.confirm("¿Confirmas la revocacion del certificado?")) {
      return;
    }

    setBusy(true);

    try {
      const contract = await getContract(true);

      const tx = await contract.invalidarCertificado(
        revokeWallet
      );

      notify("Esperando confirmacion de la revocacion...");

      const receipt = await tx.wait();

      setTransactions((previous) => [
        {
          action: "Revocacion",
          hash: tx.hash,
          block: receipt.blockNumber,
        },
        ...previous,
      ]);

      setCertificate(null);
      notify("Certificado revocado correctamente.");
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="header">
        <div className="brand">
          <GraduationCap size={44} />
          <div>
            <h1>Academic Certificates</h1>
            <p>Registro inmutable de titulos academicos</p>
          </div>
        </div>

        <button
          className="wallet-button"
          onClick={connectWallet}
          disabled={busy}
        >
          <Wallet size={19} />
          {account
            ? `${account.slice(0, 6)}...${account.slice(-4)}`
            : "Conectar MetaMask"}
        </button>
      </header>

      <main className="container">
        <section className="intro">
          <span className="eyebrow">
            DUOC UC / BCY0010
          </span>

          <h2>Plataforma de certificacion academica</h2>

          <p>
            Emision, verificacion y revocacion de
            certificados mediante tecnologia blockchain.
          </p>
        </section>

        <section className="stats">
          <article className="stat">
            <Network />
            <span>Red blockchain</span>
            <strong>Hardhat Local</strong>
          </article>

          <article className="stat">
            <ShieldCheck />
            <span>Integridad criptografica</span>
            <strong>Keccak-256</strong>
          </article>

          <article className="stat">
            <Wallet />
            <span>Rol conectado</span>
            <strong>
              {account
                ? isAdmin
                  ? "Administrador"
                  : "Usuario / Verificador"
                : "Sin conexion"}
            </strong>
          </article>

          <article className="stat">
            <ShieldCheck />
            <span>Pruebas automatizadas</span>
            <strong>17 aprobadas</strong>
          </article>
        </section>

        {message && (
          <div
            role="status"
            className={`notification ${error ? "error" : "success"}`}
          >
            {message}
          </div>
        )}

        <section className="panels">
          <article className="panel">
            <h3><FilePlus /> Emitir certificado</h3>

            <p>Operacion exclusiva del administrador.</p>

            <label>Wallet del estudiante</label>
            <input
              value={student}
              onChange={(e) => setStudent(e.target.value)}
              placeholder="0x..."
            />

            <label>Folio academico</label>
            <input
              value={folio}
              onChange={(e) => setFolio(e.target.value)}
              inputMode="numeric"
              placeholder="1002"
            />

            <label>Nombre del graduado</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre de prueba"
            />

            <label>Documento academico PDF</label>
            <input
              type="file"
              accept=".pdf"
              onChange={(e) =>
                hashFile(e.target.files?.[0], setDocumentHash)
              }
            />

            {documentHash && (
              <div className="hash">{documentHash}</div>
            )}

            <button
              disabled={!isAdmin || busy}
              onClick={issueCertificate}
            >
              Emitir certificado
            </button>

            {!isAdmin && (
              <small>Requiere wallet administradora.</small>
            )}
          </article>

          <article className="panel">
            <h3><FileSearch /> Verificar certificado</h3>

            <p>Consulta publica y comprobacion de integridad.</p>

            <label>Wallet del estudiante</label>
            <input
              value={searchWallet}
              onChange={(e) => setSearchWallet(e.target.value)}
              placeholder="0x..."
            />

            <label>Documento PDF a verificar</label>
            <input
              type="file"
              accept=".pdf"
              onChange={(e) =>
                hashFile(e.target.files?.[0], setVerificationHash)
              }
            />

            {verificationHash && (
              <div className="hash">{verificationHash}</div>
            )}

            <button
              className="secondary"
              disabled={!account || busy}
              onClick={() => verifyCertificate(false)}
            >
              Consultar registro
            </button>

            <button
              className="green"
              disabled={!account || busy}
              onClick={() => verifyCertificate(true)}
            >
              Verificar autenticidad
            </button>

            {certificate && (
              <div className="certificate">
                <h4>Certificado N.º {certificate.id}</h4>
                <p>{certificate.name}</p>

                <span
                  className={
                    certificate.active
                      ? "status active"
                      : "status revoked"
                  }
                >
                  {certificate.active ? "VIGENTE" : "REVOCADO"}
                </span>

                <div className="hash">{certificate.hash}</div>
              </div>
            )}
          </article>

          <article className="panel">
            <h3><FileX /> Revocar certificado</h3>

            <p>
              Invalida el certificado sin eliminar
              su registro original.
            </p>

            <label>Wallet del estudiante</label>
            <input
              value={revokeWallet}
              onChange={(e) => setRevokeWallet(e.target.value)}
              placeholder="0x..."
            />

            <button
              className="danger"
              disabled={!isAdmin || busy}
              onClick={revokeCertificate}
            >
              Revocar certificado
            </button>
          </article>

          <article className="panel">
            <h3><History /> Transacciones</h3>

            <p>Operaciones realizadas durante esta sesion.</p>

            {transactions.length === 0 && (
              <p className="empty">
                No hay transacciones en esta sesion.
              </p>
            )}

            {transactions.map((tx) => (
              <div className="transaction" key={tx.hash}>
                <strong>{tx.action}</strong>
                <span>Bloque: {tx.block}</span>
                <div className="hash">{tx.hash}</div>
              </div>
            ))}
          </article>
        </section>

        <section className="contract-info">
          <strong>Contrato inteligente</strong>
          <div className="hash">{ADDRESS}</div>
          <p>Ethereum local / Chain ID 31337</p>
        </section>
      </main>

      <footer>
        DUOC UC | Fundamentos de Blockchain | EFT 2026
      </footer>
    </>
  );
}

export default App;
