
 // SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// EFT - BCY0010 Fundamentos de Blockchain
// DUOC UC
// Registro Inmutable de Certificados Academicos

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract AcademicCertificates is Ownable, ReentrancyGuard {

    // [IE4 - Inmutabilidad y Libro Contable]
    struct Certificado {
        uint256 idCertificado;
        string nombreGraduado;
        bytes32 hashContenido;
        bool activo;
    }

    // [IE5 - Uso de Wallets y Llaves]
    // Registro de certificados asociados a wallets.
    mapping(address => Certificado) public certificados;

    // Control adicional para evitar folios duplicados.
    mapping(uint256 => bool) public foliosUtilizados;

    // Eventos registrados en la blockchain.
    event CertificadoEmitido(
        address indexed studentWallet,
        uint256 idCertificado,
        bytes32 hashContenido
    );

    event CertificadoInvalidado(
        address indexed studentWallet,
        uint256 idCertificado
    );

    // El creador del contrato sera el administrador.
    constructor() Ownable(msg.sender) {}

    /**
     * Emite un certificado academico.
     * Solo la institucion educativa puede emitirlo.
     */
    function emitirCertificado(
        address studentWallet,
        uint256 idCertificado,
        string memory nombreGraduado,
        bytes32 hashContenido
    ) external onlyOwner nonReentrant {

        // TODO 1 - Validacion de wallet.
        // [IE5 - Uso de Wallets y Llaves]
        require(
            studentWallet != address(0),
            "Wallet del estudiante invalida"
        );

        // TODO 2 - Prevencion de duplicidad por wallet.
        // [IE4 - Inmutabilidad y Libro Contable]
        require(
            certificados[studentWallet].idCertificado == 0,
            "El estudiante ya posee un certificado"
        );

        // TODO 3 - Validacion criptografica.
        // [IE2 - Criptografia Aplicada]
        require(
            hashContenido != bytes32(0),
            "El hash del certificado no puede ser vacio"
        );

        // Validacion adicional: folio mayor que cero.
        require(
            idCertificado > 0,
            "El folio debe ser mayor que cero"
        );

        // Validacion adicional: folio unico.
        require(
            !foliosUtilizados[idCertificado],
            "El folio ya se encuentra registrado"
        );

        // Validacion adicional: nombre obligatorio.
        require(
            bytes(nombreGraduado).length > 0,
            "El nombre del graduado no puede ser vacio"
        );

        // Registrar certificado en la blockchain.
        certificados[studentWallet] = Certificado({
            idCertificado: idCertificado,
            nombreGraduado: nombreGraduado,
            hashContenido: hashContenido,
            activo: true
        });

        // Marcar el folio como utilizado.
        foliosUtilizados[idCertificado] = true;

        // Registrar evento de emision.
        emit CertificadoEmitido(
            studentWallet,
            idCertificado,
            hashContenido
        );
    }

    /**
     * Invalida un certificado previamente emitido.
     * Solo el administrador puede ejecutar esta funcion.
     */
    function invalidarCertificado(
        address studentWallet
    ) external onlyOwner nonReentrant {

        // TODO 4 - Validacion de certificado activo.
        // [IE4 - Inmutabilidad y Libro Contable]
        require(
            certificados[studentWallet].activo == true,
            "El certificado no existe o ya fue invalidado"
        );

        // Revocar sin eliminar el registro original.
        certificados[studentWallet].activo = false;

        // Registrar evento de invalidacion.
        emit CertificadoInvalidado(
            studentWallet,
            certificados[studentWallet].idCertificado
        );
    }

    /**
     * Permite consultar un certificado vigente.
     * Cualquier usuario puede realizar esta consulta.
     */
    function verificarCertificado(
        address studentWallet
    )
        external
        view
        returns (
            uint256 idCertificado,
            string memory nombreGraduado,
            bytes32 hashContenido,
            bool activo
        )
    {
        // TODO 5 - Validacion de existencia y vigencia.
        // [IE5 - Uso de Wallets y Llaves]
        require(
            certificados[studentWallet].activo == true,
            "El certificado no existe o no esta vigente"
        );

        Certificado memory cert = certificados[studentWallet];

        return (
            cert.idCertificado,
            cert.nombreGraduado,
            cert.hashContenido,
            cert.activo
        );
    }

    /**
     * Funcion adicional para consultar el historial.
     * Permite visualizar certificados incluso revocados.
     */
    function consultarHistorial(
        address studentWallet
    )
        external
        view
        returns (
            uint256 idCertificado,
            string memory nombreGraduado,
            bytes32 hashContenido,
            bool activo
        )
    {
        require(
            certificados[studentWallet].idCertificado != 0,
            "El certificado no existe"
        );

        Certificado memory cert = certificados[studentWallet];

        return (
            cert.idCertificado,
            cert.nombreGraduado,
            cert.hashContenido,
            cert.activo
        );
    }

    /**
     * Funcion adicional para comprobar la integridad
     * de un documento mediante su hash criptografico.
     */
    function verificarIntegridad(
        address studentWallet,
        bytes32 hashDocumento
    ) external view returns (bool) {

        require(
            certificados[studentWallet].activo,
            "El certificado no existe o no esta vigente"
        );

        return (
            certificados[studentWallet].hashContenido
            == hashDocumento
        );
    }
}
