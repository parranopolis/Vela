import { AppointmentData, ClientData } from "@/types";
import { clientFetchData } from "@/lib/services/clients";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {Timestamp} from "firebase/firestore"
import { DeleteAppointment } from "@/lib/services/appointmensts";
import { UserForm } from "./forms";

/**
 * Appointment Data Card
 * In this card we have info about the uncoming appointments, names, associates working on it, dates, status of the leads.
 * @param CardInfo;
 * @returns UI component. -> info about appointments
 */ 

interface AppointmentCardProps {
    CardInfo: AppointmentData;
    onDeleteSuccess?: (deletedId: string) => void;
}
export function AppointmentCard({CardInfo, onDeleteSuccess}: AppointmentCardProps) {
    const [activeId, setActiveId] = useState<string | null>(null)

    


    return(<>
        <section className='bg-white border border-text-gray rounded-3xl border-dashed p-4 flex flex-col gap-3' onClick={() => setActiveId(CardInfo.clientId)}>
            <article className='flex justify-between'>
                <div className='w-4/6'>
                    <span className='font-semibold'>{CardInfo.clientName} {CardInfo.clientLastName}</span>
                </div>
                <BadgeLeadStatus leadStatus={CardInfo.leadStatus} />
            </article>
            <article className='flex flex-row gap-1 text-center items-center'>
                <CoOwnersInitials coOwnersMeta={CardInfo.coOwnersMeta} />
            </article> 
            <aside className='text-text-gray'>
                <div>{formatDate(CardInfo.date)}</div>
            </aside>
        </section>
        <AnimatePresence>


        {activeId && (
            <OpenAppointmentDetails 
                clientInfo={CardInfo} 
                onClose={()=> setActiveId(null)}
                onDeleteSuccess={onDeleteSuccess}
            />
        )
    }
    </AnimatePresence>
    </>)
}


// Appointment Card Details
// Here, is the full info about the appointment, client data, notes, last interacctions, assiates, owners. 
// gets active once we click in the parent component.

interface OpenAppointmentDetails {
    clientInfo: AppointmentData,
    onClose : () => void
    onDeleteSuccess? : (deletedId:string) => void; 
}

function OpenAppointmentDetails({clientInfo, onClose, onDeleteSuccess}: OpenAppointmentDetails) {

    const [data,setData] = useState<ClientData | null>(null)
    const [loading,setLoading] = useState(true)
    const [isDeleting, setIsDeleting] = useState(false);
    const [isEditing, setIsEditing] = useState(false);

    useEffect(()=>{
        async function loadingData() {
            setLoading(true)
            try{
                const response = await clientFetchData(clientInfo.clientId) as ClientData
                setData(response)
            }catch(error){
                console.error(error)
            }finally{
                setLoading(false)
            }
        }
        loadingData()
    },[clientInfo.clientId])
    
    const handleDelete = async () => {
        if (!clientInfo.id) return;

        try {
            setIsDeleting(true);
            await DeleteAppointment(clientInfo.id);
            
            // 1. Notificar al padre para eliminarlo del estado local
            if (onDeleteSuccess) {
                onDeleteSuccess(clientInfo.id);
            }
            
            // 2. Cerrar el modal
            onClose();
        } catch (error) {
            console.error("Error al eliminar la cita:", error);
        } finally {
            setIsDeleting(false);
        }
    };
    return (
    <>
        {!loading && (
            <motion.section
                className="bg-dark-accent/80 text-text-primary fixed inset-0 z-50 h-full flex flex-col items-center justify-center"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
            >
                <motion.section 
                    className="rounded-2xl m-8 flex flex-col mx-auto w-11/12 lg:max-w-3/6 md:w-3/4 overflow-y-auto max-h-[92vh] my-auto bg-navy-accent"
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                >
                    {isEditing ? (
                        /* Edit View */
                        <div className="p-6 bg-white rounded-2xl text-black">
                            <div className="flex justify-between items-center mb-4">
                                <h2 className="text-2xl font-bold">Edit Appointment</h2>
                                <button 
                                    onClick={() => setIsEditing(false)} 
                                    className="text-gray-500 hover:text-black font-semibold"
                                >
                                    Cancel
                                </button>
                            </div>
                            <UserForm 
                                initialData={data ?? undefined} 
                                appointmentId={clientInfo.id} 
                                onSuccess={() => {
                                    setIsEditing(false);
                                    onClose();
                                }} 
                            />
                        </div>
                    ) : (
                        /* Read-Only Details View */
                        <>
                            {/* Header */}
                            <article className='flex justify-between items-center rounded-t-2xl text-white p-6'>
                                <div className="flex justify-end flex-col">
                                    <h2 className="text-3xl font-semibold">{data?.firstName} {data?.lastName}</h2>
                                    <h4 className="text-sm">Appointment information</h4>
                                </div>
                                <div>
                                    <ion-icon onClick={onClose} className="text-3xl cursor-pointer" name="close-circle-outline"></ion-icon>
                                </div>
                            </article>

                            {/* Details Body */}
                            <section className='p-4 flex flex-col gap-4 bg-white'>
                                <article className='flex flex-row justify-between items-center gap-2'>
                                    <div>
                                        <span className="text-xs">Sale Owners</span>
                                        <CoOwnersInitials coOwnersMeta={clientInfo.coOwnersMeta} />
                                    </div>
                                    <BadgeLeadStatus leadStatus={clientInfo.leadStatus} />
                                </article>
                                <p className='text-text-gray'>{formatDate(clientInfo.date)}</p>

                                <h2 className="text-lg">Notes</h2>
                                <article>
                                    <p className="shadow rounded-2xl p-4 bg-white">{data?.notes}</p>
                                </article>

                                <h2 className="text-lg">Contact</h2>
                                <section className='bg-white rounded-2xl shadow'> 
                                    <article className={`flex flex-col md:flex-row md:justify-between p-4 ${data?.email === '' && data?.address === '' ? '' : 'border-b border-text-gray/40'}`}>
                                        {data?.email && (
                                            <div className='flex md:justify-center items-center'>
                                                <ion-icon name="mail-outline"></ion-icon>&nbsp;{data?.email}
                                            </div>
                                        )}
                                        <div className='flex md:justify-center items-center'>
                                            <ion-icon name="call-outline"></ion-icon>&nbsp;{data?.phoneNumber}
                                        </div>
                                    </article>
                                    {data?.state && (
                                        <article className="bg-white flex items-center rounded-b-2xl p-4">                        
                                            <ion-icon name="location-outline"></ion-icon>
                                            <span>{data?.address} </span>
                                            <span>{data?.city}, </span>
                                            <span>{data?.state}, </span>
                                            <span>{data?.zipCode}</span>
                                        </article>
                                    )}
                                </section>
                            </section>

                            {/* Action Buttons */}
                            <article className="text-xl flex justify-around py-4 gap-4 bg-white rounded-b-2xl pb-4">
                                <button 
                                    onClick={handleDelete} 
                                    disabled={isDeleting}
                                    className="py-2 px-6 rounded-2xl bg-hot w-1/3 disabled:opacity-50"
                                >
                                    {isDeleting ? 'Deleting...' : 'Delete'}
                                </button>
                                <button 
                                    onClick={() => setIsEditing(true)} 
                                    className="py-2 px-6 rounded-2xl bg-third-light w-1/3"
                                >
                                    Update
                                </button>
                            </article>
                        </>
                    )}
                </motion.section>
            </motion.section>
        )}
    </>
);
}

/**
 * No Appointments Card
 * This card is displayed when there are no appointments to show. It provides a message and a link to scan a client sheet to add an appointment.
 * @param param0 
 * @returns 
 */

export function NoAppointmentsCard({message}: {message: string}) {
    return (
        <article className='text-center border-text-gray border bg-white border-dashed rounded-3xl py-8 px-4'>
            <p><ion-icon name="checkmark-circle-outline"></ion-icon></p>
            <p className="font-semibold">{message}</p>
            <p>You&apos;re all caught up!. <span className="text-text-muted font-semibold"><Link href="/newentry/scanner"> Scan a client sheet</Link></span> to add one.</p>
        </article>
    )
}

/**
 * CoOwners Initials
 * This component displays the initials of co-owners associated with an appointment. It takes a record of co-owners metadata and extracts their initials to display them in a styled format.    
 * @param param0 
 * @returns 
 */

function CoOwnersInitials({coOwnersMeta}: {coOwnersMeta: Record<string, { initials: string }>}) {
      const q = coOwnersMeta
    const coOwnersInitials: string[] = [];
    Object.values(q).forEach((userId) => {
        coOwnersInitials.push(userId.initials);
    })

    return (
        <div className='flex flex-row gap-1 text-center items-center'>
            {coOwnersInitials.map((initials, index) => (
                <div  key={index} className='p-2 rounded-full bg-third-transparent text-third font-bold text-xs'>{initials}</div>
            ))}
        </div>
    );
}

function BadgeLeadStatus({leadStatus}: {leadStatus: string}) {
 const leadConfig: Record<string, { bg: string; text: string; dot: string }> = {
    hot: { bg: 'bg-hot/30', text: 'text-text-hot', dot: 'bg-hot' },
    warm: { bg: 'bg-warm/30', text: 'text-text-warm', dot: 'bg-warm' },
    cold: { bg: 'bg-cold/30', text: 'text-cold', dot: 'bg-cold' }
};
    const status = leadStatus.toLowerCase();
    const config = leadConfig[status] || leadConfig.cold;
    return (
        <div className={`px-2 text-xs h-6 ${config.bg} ${config.text} font-bold  rounded-3xl flex justify-end items-center`}><div className={`w-2 h-2 rounded-full ${config.dot}`}></div>&nbsp;&nbsp;<span>{leadStatus} Lead</span></div>
    )
}

function formatDate(date: Timestamp) {
    // Verificación de seguridad por si la fecha viene vacía
    if (!date?.toDate) {
        return <span>Start: N/A</span>;
    }

    const dateObject = date.toDate();
    const formattedDate = new Intl.DateTimeFormat('en-US', {
        month: 'long',
        day: '2-digit',
        year: 'numeric'
    }).format(dateObject);

    return (
        <span className="flex items-center gap-1">
            <ion-icon className='text-black font-bold' name="calendar-outline"></ion-icon>
            <span className='text-text-gray'>{formattedDate}</span>
        </span>
    );
}