import hre from "hardhat";
import { expect } from "chai";

describe("Contrato: AcademicCertificates (Pruebas Unitarias)", function () {
  let ethers;
  let AcademicCertificates;
  let contract;
  let owner;
  let student;
  let validator;
  let hash;

  beforeEach(async function () {
    const connection = hre.network.getOrCreate
      ? await hre.network.getOrCreate()
      : null;

    ethers = connection ? connection.ethers : hre.ethers;

    [owner, student, validator] = await ethers.getSigners();

    AcademicCertificates = await ethers.getContractFactory(
      "AcademicCertificates"
    );

    contract = await AcademicCertificates.deploy();
    await contract.waitForDeployment();

    hash = ethers.keccak256(
      ethers.toUtf8Bytes("Certificado Academico 2026")
    );
  });

  // ==========================================
  // 1. DESPLIEGUE E INICIALIZACION
  // ==========================================

  describe("Despliegue e Inicializacion", function () {

    it("01 - Debe asignar el propietario correcto", async function () {
      expect(await contract.owner()).to.equal(owner.address);
    });

  });

  // ==========================================
  // 2. EMISION DE CERTIFICADOS
  // ==========================================

  describe("Emision de Certificados", function () {

    it("02 - Debe permitir al Owner emitir un certificado", async function () {
      await expect(
        contract.connect(owner).emitirCertificado(
          student.address,
          1001,
          "Estudiante de Prueba",
          hash
        )
      )
        .to.emit(contract, "CertificadoEmitido")
        .withArgs(student.address, 1001, hash);

      const cert = await contract.certificados(student.address);

      expect(cert.idCertificado).to.equal(1001);
      expect(cert.nombreGraduado).to.equal("Estudiante de Prueba");
      expect(cert.hashContenido).to.equal(hash);
      expect(cert.activo).to.be.true;
    });

    it("03 - Debe rechazar la emision no autorizada", async function () {
      await expect(
        contract.connect(student).emitirCertificado(
          student.address,
          1001,
          "Estudiante de Prueba",
          hash
        )
      )
        .to.be.revertedWithCustomError(
          contract,
          "OwnableUnauthorizedAccount"
        )
        .withArgs(student.address);
    });

    it("04 - Debe rechazar una wallet invalida", async function () {
      await expect(
        contract.emitirCertificado(
          ethers.ZeroAddress,
          1001,
          "Estudiante de Prueba",
          hash
        )
      ).to.be.revertedWith("Wallet del estudiante invalida");
    });

    it("05 - Debe rechazar un hash vacio", async function () {
      await expect(
        contract.emitirCertificado(
          student.address,
          1001,
          "Estudiante de Prueba",
          ethers.ZeroHash
        )
      ).to.be.revertedWith(
        "El hash del certificado no puede ser vacio"
      );
    });

    it("06 - Debe rechazar un nombre vacio", async function () {
      await expect(
        contract.emitirCertificado(
          student.address,
          1001,
          "",
          hash
        )
      ).to.be.revertedWith(
        "El nombre del graduado no puede ser vacio"
      );
    });

    it("07 - Debe rechazar un folio igual a cero", async function () {
      await expect(
        contract.emitirCertificado(
          student.address,
          0,
          "Estudiante de Prueba",
          hash
        )
      ).to.be.revertedWith(
        "El folio debe ser mayor que cero"
      );
    });

    it("08 - Debe impedir certificados duplicados", async function () {
      await contract.emitirCertificado(
        student.address,
        1001,
        "Estudiante de Prueba",
        hash
      );

      await expect(
        contract.emitirCertificado(
          student.address,
          1002,
          "Estudiante Duplicado",
          hash
        )
      ).to.be.revertedWith(
        "El estudiante ya posee un certificado"
      );
    });

    it("09 - Debe impedir folios duplicados", async function () {
      await contract.emitirCertificado(
        student.address,
        1001,
        "Estudiante de Prueba",
        hash
      );

      await expect(
        contract.emitirCertificado(
          validator.address,
          1001,
          "Otro Estudiante",
          hash
        )
      ).to.be.revertedWith(
        "El folio ya se encuentra registrado"
      );
    });

  });

  // ==========================================
  // 3. INTEGRIDAD CRIPTOGRAFICA
  // ==========================================

  describe("Integridad Criptografica", function () {

    beforeEach(async function () {
      await contract.emitirCertificado(
        student.address,
        1001,
        "Estudiante de Prueba",
        hash
      );
    });

    it("10 - Debe verificar un documento original", async function () {
      expect(
        await contract.connect(validator).verificarIntegridad(
          student.address,
          hash
        )
      ).to.be.true;
    });

    it("11 - Debe detectar un documento falsificado", async function () {
      const hashFalso = ethers.keccak256(
        ethers.toUtf8Bytes("Certificado Falsificado")
      );

      expect(
        await contract.connect(validator).verificarIntegridad(
          student.address,
          hashFalso
        )
      ).to.be.false;
    });

  });

  // ==========================================
  // 4. REVOCACION E INACTIVACION
  // ==========================================

  describe("Revocacion e Inactivacion", function () {

    beforeEach(async function () {
      await contract.emitirCertificado(
        student.address,
        1001,
        "Estudiante de Prueba",
        hash
      );
    });

    it("12 - Debe permitir al Owner invalidar un certificado", async function () {
      await expect(
        contract.connect(owner).invalidarCertificado(
          student.address
        )
      )
        .to.emit(contract, "CertificadoInvalidado")
        .withArgs(student.address, 1001);

      const cert = await contract.certificados(student.address);

      expect(cert.activo).to.be.false;
    });

    it("13 - Debe impedir una revocacion no autorizada", async function () {
      await expect(
        contract.connect(validator).invalidarCertificado(
          student.address
        )
      )
        .to.be.revertedWithCustomError(
          contract,
          "OwnableUnauthorizedAccount"
        )
        .withArgs(validator.address);
    });

    it("14 - Debe impedir una doble revocacion", async function () {
      await contract.invalidarCertificado(student.address);

      await expect(
        contract.invalidarCertificado(student.address)
      ).to.be.revertedWith(
        "El certificado no existe o ya fue invalidado"
      );
    });

    it("15 - Debe rechazar la verificacion de certificados revocados", async function () {
      await contract.invalidarCertificado(student.address);

      await expect(
        contract.connect(validator).verificarCertificado(
          student.address
        )
      ).to.be.revertedWith(
        "El certificado no existe o no esta vigente"
      );
    });

    it("16 - Debe conservar el registro del certificado revocado", async function () {
      await contract.invalidarCertificado(student.address);

      const cert = await contract.consultarHistorial(
        student.address
      );

      expect(cert.idCertificado).to.equal(1001);
      expect(cert.nombreGraduado).to.equal("Estudiante de Prueba");
      expect(cert.hashContenido).to.equal(hash);
      expect(cert.activo).to.be.false;
    });

  });

  // ==========================================
  // 5. CONSULTA DE CERTIFICADOS
  // ==========================================

  describe("Consulta de Certificados", function () {

    it("17 - Debe rechazar certificados inexistentes", async function () {
      await expect(
        contract.connect(validator).verificarCertificado(
          student.address
        )
      ).to.be.revertedWith(
        "El certificado no existe o no esta vigente"
      );
    });

  });

});