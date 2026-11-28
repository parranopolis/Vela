'use client'
import { ClientData, UserData } from "@/types";
import React, { useEffect, useState} from "react";
import { Timestamp } from "firebase/firestore";
import { getAllUserData, getCoOwners } from '@/lib/services/users'
import { setClientData, searchClientDuplicates } from '@/lib/services/clients'
import { setUpAppointment, updateAppointment } from "@/lib/services/appointmensts";
import { useAuth } from "@/lib/firebase/auth-context";
import { useRouter } from "next/navigation";
import { Button } from "./buttons";
import { AppointmentData } from "@/types";

/**
* Form component for new entries; retrieves data from localStorage (configured in /scanner)
* Prepares objects with the appropriate structures for submission to Firebase
* Data includes information from inputs, divs, arrays, select elements, among others
* Calculates dates and document co-owners.
* @returns component
 */

interface UserFormProps{
    initialData? : ClientData;
    appointmentId?: string;
    onSuccess?: ()=> void
}
export function UserForm ({initialData, appointmentId, onSuccess}: UserFormProps) {
    const isEditMode = Boolean(appointmentId); // Determine if we are in edit mode based on the presence of appointmentId
    const route = useRouter()
    const currentDate = new Date()
    const { user } = useAuth()
    
    // Implement lazy loading for the state at runtime using data from localStorage.
    const [clientInfo, setClientInfo] = useState<ClientData>(() => {
        if (initialData) return initialData;

        
        const defaultState: ClientData = {
            id: '',
            ownerId: '',
            ownerInitials: '',
            firstName: '',
            lastName: '',
            notes: '',
            dateCreatedAt: Timestamp.fromDate(currentDate),
            address: '',
            city: '',
            state: '',
            zipCode: '',
            phoneNumber: '',
            email: '',
            birthdate: '',
            anniversary: '',
            significantOtherName: '',
            significantOtherBirthdate: '',
            ringSize: '',
        };

        if (typeof window !== 'undefined') {
            const data = localStorage.getItem('clientData');
            if (data) {
                try {
                    const parsedData = JSON.parse(data);
                    return { ...defaultState, ...parsedData };
                } catch (e) {
                    console.error("Error parsing localstorage data", e);
                }
            }
        }
        return defaultState;
    });

    const [appointmentDate, setAppointmentDate] = useState(calculateAppointmentDate())
    const [leadStatus, setLeadStatus ] = useState('Hot')


    const handleChange2 = (e: React.ChangeEvent<HTMLInputElement>) => {
        e.preventDefault()
        setAppointmentDate(e.target.value);
    }
    // captures changes in the inputs, if any
    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setClientInfo((prevData) => ({
            ...prevData,
            [name]: value
        }));
    };
    // handles form submission to Firebase
 // Convierte el handler a async
const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // 1. Validar sesión del usuario
    if (!user?.uid) {
        alert("User session not found.");
        return;
    }

    const futureAppointmentDate = new Date(`${appointmentDate}T00:00:00Z`);

    // ==========================================
    // MODO EDICIÓN (Actualizar cita existente)
    // ==========================================
    if (isEditMode && appointmentId) {
        try {
            // Preparar payload parcial respetando los tipos de AppointmentData
            const updatedAppointmentPayload: Partial<AppointmentData> = {
                clientName: clientInfo.firstName,
                clientLastName: clientInfo.lastName,
                notes: clientInfo.notes,
                leadStatus: leadStatus as 'Hot' | 'Warm' | 'Cold',
                date: Timestamp.fromDate(futureAppointmentDate),
            };

            // 1. Guardar cambios en Firestore
            await updateAppointment(appointmentId, updatedAppointmentPayload);

            // 2. Notificar éxito y cerrar modal a través del callback
            alert('Appointment Updated Successfully!');
            if (onSuccess) {
                onSuccess();
            }
            return;
        } catch (error) {
            console.error("Error updating appointment:", error);
            alert("Failed to update appointment. Please try again.");
            return;
        }
    }

    // ==========================================
    // MODO CREACIÓN (Nueva cita desde cero)
    // ==========================================
    const selectedCoOwners = JSON.parse(localStorage.getItem('coOwnersSelected') || '[]');
    const coOwners: string[] = [];
    let coOwnersMeta: Record<string, { initials: string }> = {};

    for (const { userId, initials } of selectedCoOwners) {
        coOwners.push(userId);
        coOwnersMeta[userId] = { initials };
    }

    // Validaciones de reglas de negocio para Co-Owners
    if (!coOwners.includes(user.uid)) {
        alert("Add yourself as an Owner");
        return;
    }

    if (coOwners.length < 2 || coOwners.length > 3) {
        alert("Check your TO's rules (Must have between 2 and 3 owners)");
        return;
    }

    try {
        // 1. Reutilizar cliente existente si el teléfono coincide, o crear uno nuevo
        let clientId: string;
        const duplicateClients = await searchClientDuplicates(clientInfo.phoneNumber);

        if (duplicateClients && duplicateClients.length > 0) {
            clientId = duplicateClients[0].id;
        } else {
            clientId = await setClientData(clientInfo);
        }

        // 2. Construir objeto completo de la nueva cita
        const appointmentData: Omit<AppointmentData, 'id'> = {
            primaryOwnerId: clientInfo.ownerId,
            clientName: clientInfo.firstName,
            clientLastName: clientInfo.lastName,
            notes: clientInfo.notes,
            createdAt: Timestamp.fromDate(currentDate),
            date: Timestamp.fromDate(futureAppointmentDate),
            clientId: clientId,
            coOwners: coOwners,
            coOwnersMeta: coOwnersMeta,
            leadStatus: leadStatus as 'Hot' | 'Warm' | 'Cold',
            saleStatus: 'set_up',
        };

        // 3. Crear cita en Firestore
        await setUpAppointment(appointmentData);

        // 4. Limpiar estado local y redirigir
        alert('Appointment Successfully Created');
        localStorage.clear();
        route.push('/dashboard');

    } catch (error) {
        console.error("Error submitting appointment:", error);
        alert("Failed to create appointment. Please check your connection or details.");
    }
};

    // const createAppointment = (clientInfo)
    const handleLeadStatus = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setLeadStatus(e.target.value)
    }
    // clean the local Storage if the page gets re-loaded
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
        e.preventDefault();
        e.returnValue = '';
        };
        
        localStorage.removeItem('coOwnersSelected'); // Wipes data immediately and cleanly
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload)
        };
  }, []);

  useEffect(() =>{
    if(isEditMode || !clientInfo.phoneNumber) return; // Skip if in edit mode or phone number is empty
    searchClientDuplicates(clientInfo.phoneNumber) // check if we have another user with same phone number
                    .then((data) =>{
                        if(data && data.length > 0){ // if we have it, return the info.
                            alert('This Client Already Exist.')
                                return data[0].id // return the user ID
                            }
                    })
  },[clientInfo.phoneNumber, isEditMode, clientInfo.id])

    return<>
        <section>
            <form className="flex flex-col gap-4 [&_input]:border-2 [&_input]:rounded-2xl [&_input]:p-4 [&_input]:w-full p-4 [&_input]:my-2" onSubmit={handleSubmit}> 
                <article>
                    <h1 className="text-2xl font-bold">Customer Information</h1>
                </article>
                <article>
                    <label htmlFor="leadStatus" className="text-2xl">Select Lead Status:</label>
                    <select id="leadStatus" name='leadStatus' value={leadStatus} onChange={handleLeadStatus} className="text-2xl text-red-600">
                        <option value="Hot">Hot</option>
                        <option value="Warm">Warm</option>
                        <option value="Cold">Cold</option>
                    </select>
                </article>
                <article className='flex flex-col gap-4'>
                    <label htmlFor="firstName">First Name
                        <input onChange={handleChange} type='text' id='firstName' name='firstName' placeholder="First Name" className=" clientDataInfo" required value={clientInfo.firstName}/>
                    </label>
                    <label htmlFor="lastName">Last Name
                        <input onChange={handleChange} type='text' id='lastName' name='lastName' placeholder="Last Name" className=" clientDataInfo" required value={clientInfo.lastName}/>
                    </label>
                    <label htmlFor="phoneNumber">Phone Number
                        <input onChange={handleChange} type='text' maxLength={14} id='phoneNumber' name='phoneNumber' placeholder="Phone Number" className=" clientDataInfo" required value={clientInfo.phoneNumber}/>
                    </label>
                    <label htmlFor="email">Email
                        <input onChange={handleChange} type='email' id='email' name='email' placeholder="Email" className=" clientDataInfo" value={clientInfo.email}/>
                    </label>
                </article>
                <article>
                    <label htmlFor="notes">Notes
                        <textarea onChange={handleChange} id='notes' name='notes' placeholder="Notes" 
                        className="field-sizing-content min-h-10 resize-none overflow-hidden w-full border-2 rounded-2xl p-2 clientDataInfo" required value={clientInfo.notes}/>
                    </label>
                </article>
                <article>
                    <label htmlFor="date">Select your Appointment Date</label>
                    <input type="date" id='date' defaultValue={appointmentDate} onChange={handleChange2}/>
                </article>
                <article>
                    <div className="mb-4">Owner - People included on this Sale</div>
                    <div className='flex gap-4'>
                        <CoOwners/>
                    </div>
                </article>
                <article>
                    <label htmlFor="ringSize">Ring Size
                        <input onChange={handleChange} type='string' maxLength={2} id='ringSize' name='ringSize' placeholder="" className=" clientDataInfo" value={clientInfo.ringSize}/>
                    </label>
                </article>
                <hr></hr>
                
                <article>
                    <label htmlFor="address">Address
                        <input onChange={handleChange} type='text' id='address' name='address' placeholder="Address" className=" clientDataInfo" value={clientInfo.address}/>
                    </label>
                    <label htmlFor="city">City
                        <input onChange={handleChange} type='text' id='city' name='city' placeholder="City" className=" clientDataInfo" value={clientInfo.city}/>
                    </label>
                    <label htmlFor="state">State
                        <input onChange={handleChange} type='text' id='state' name='state' maxLength={2} placeholder="State" className="uppercase " value={clientInfo.state}/>
                    </label>
                    <label htmlFor="zipCode">Zip Code
                        <input onChange={handleChange} type='text' id='zipCode' name='zipCode' placeholder="Zip Code" className=" clientDataInfo" value={clientInfo.zipCode}/>
                    </label>
                </article>
                <hr></hr>
                <article>
                    <label htmlFor="birthdate">Birthdate
                        <input onChange={handleChange} type='text' id='birthdate' name='birthdate' placeholder="Birthdate" className=" clientDataInfo" value={clientInfo.birthdate}/>
                    </label>
                    <label htmlFor="anniversary">Anniversary
                        <input onChange={handleChange} type='text' id='anniversary' name='anniversary' placeholder="Anniversary" className=" clientDataInfo" value={clientInfo.anniversary} />
                    </label>
                    <label htmlFor="significantOtherName">Significant Other Name
                        <input onChange={handleChange} type='text' id='significantOtherName' name='significantOtherName' placeholder="Significant Other Name" className=" clientDataInfo" value={clientInfo.significantOtherName}/>
                    </label>
                    <label htmlFor="significantOtherBirthdate">Significant Other Birthdate
                        <input onChange={handleChange} type='text' id='significantOtherBirthdate' name='significantOtherBirthdate' placeholder="Significant Other Birthdate" className=" clientDataInfo" value={clientInfo.significantOtherBirthdate} />
                    </label>
                </article>
                <Button text={'Create New Record'}/>
            </form>
        </section>

    </>
}
/**
* Determines if the date is empty or in the past; if so, selects a date 7 days from today. 
* Otherwise, retrieves the selected date from localStorage.
* @returns A string in YYYY-MM-DD format representing the chosen date.
*/

const calculateAppointmentDate = () =>{
    if(typeof window !== 'undefined'){
        const w = localStorage.getItem('appointmentDate')
        if(w){

            const timestamp = JSON.parse(w); // parsea el string a objeto
            const todayDate = new Date(); // obtiene el dia de hoy
            todayDate.setDate(todayDate.getDate() + 7) 
            const todayDateFormat_yyyyMMdd = todayDate.toLocaleDateString('en-CA'); //  
            if(timestamp.nanoseconds == null){
                return todayDateFormat_yyyyMMdd
            }
            const dateString = new Date(timestamp.seconds * 1000).toISOString().split('T')[0];
            return dateString < todayDateFormat_yyyyMMdd ? todayDateFormat_yyyyMMdd : dateString
            
        }
    }
}

/**
*
* Handles changes to co-owners, manages duplicates and display formatting,
* and prepares everything to construct the final object for submission to Firestore. 
* @returns A component containing the users to be displayed. 
*/

interface CoOwnersProps {
    initialCoOwnersMeta?: Record<string, { initials: string }>;
}

function CoOwners({ initialCoOwnersMeta }: CoOwnersProps): React.ReactNode {
    const [initials, setInitials] = useState<UserData[]>([]);
    const [coOwnersInitialError, setCoOwnersInitialError] = useState(false);
    const [readyToSent, setReadyToSent] = useState<UserData[]>([]);
    const [test, setTest] = useState<string[]>([]);

    useEffect(() => {
        // Modo Edición
        if (initialCoOwnersMeta && Object.keys(initialCoOwnersMeta).length > 0) {
            const formattedUsers: UserData[] = Object.entries(initialCoOwnersMeta).map(([userId, meta]) => ({
                userId,
                initials: meta.initials,
                firstName: '',
                lastName: '',
                email: '',
                phoneNumber: '',
                associateNumber: ''
            }));
            setInitials(formattedUsers);
            setTest(Object.keys(initialCoOwnersMeta));
            return;
        }

        // Modo Creación (localStorage)
        if (typeof window !== 'undefined') {
            const coOwnersLocalStorageSavedData = localStorage.getItem('coOwners');
            if (coOwnersLocalStorageSavedData) {
                try {
                    const w = JSON.parse(coOwnersLocalStorageSavedData);
                    const filtered = w.filter((item: string) => item !== null && item !== undefined);
                    
                    if (filtered.length > 0) {
                        getCoOwners(filtered)
                            .then(data => {
                                if (data) {
                                    if (filtered.length !== data.length) setCoOwnersInitialError(true);
                                    setInitials(data);
                                }
                            })
                            .catch(err => {
                                console.error("Error loading co-owners:", err);
                                setInitials([]);
                            });
                    } else {
                        getAllUsers();
                    }
                } catch (e) {
                    console.error("Error parsing coOwners", e);
                    getAllUsers();
                }
            } else {
                getAllUsers();
            }
        }
    }, [initialCoOwnersMeta]);

    const getAllUsers = () => {
        getAllUserData()
            .then((data) => {
                if (data) setInitials(data);
            })
            .catch(console.error);
    };

    const handleChange = (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => {
        const elementId = e.currentTarget.id; 
        const innerCircle = e.currentTarget.firstElementChild as HTMLElement;
        if (!innerCircle) return;

        const isAlreadySelected = innerCircle.classList.contains('bg-navy-accent');

        if (test.length < 3 || isAlreadySelected) {
            innerCircle.classList.toggle('bg-navy-accent');
            innerCircle.classList.toggle('bg-third-light');
            innerCircle.classList.toggle('text-white');

            if (!isAlreadySelected) {
                setTest((prev) => [...prev, elementId]);
                const foundUser = initials.find(u => u.userId === elementId);
                if (foundUser) {
                    const newReadyToSent = [...readyToSent, foundUser];
                    setReadyToSent(newReadyToSent);
                    localStorage.setItem('coOwnersSelected', JSON.stringify(newReadyToSent));
                }
            } else {
                setTest((prev) => prev.filter(id => id !== elementId));
                const newReadyToSent = readyToSent.filter(u => u.userId !== elementId);
                setReadyToSent(newReadyToSent);
                localStorage.setItem('coOwnersSelected', JSON.stringify(newReadyToSent));
            }
        }
    };
    return (
        <>
            {initials.length === 0 ? (
                <span>Loading Co-Owners...</span>
            ) : (
                <>
                    {initials.map((w) => (
                        <div key={w.userId} id={w.userId} onClick={handleChange}>
                            <div className="border flex w-14 justify-center rounded-full p-4 bg-third-light">
                                {w.initials}
                            </div>
                            {coOwnersInitialError && (
                                <>
                                    <div>{w.firstName}</div>
                                    <div>{w.lastName}</div>
                                </>
                            )}
                        </div>
                    ))}
                    {coOwnersInitialError && (
                        <div onClick={getAllUsers} className="bg-secondary text-black flex justify-center items-center rounded-full w-14 border h-14 cursor-pointer">
                            <ion-icon name="add-outline"></ion-icon>
                        </div>
                    )}
                </>
            )}
        </>
    );
}